// End-to-end check of the Pazza API against the pazza_test database.
// Usage: npm run verify:pazza   (needs MONGO_CONNECTION_STRING in .env)
//
// Safety: the database name is hard-coded to pazza_test and every destructive
// call goes through assertTestDb(). It never reads MONGO_DB_NAME.
import mongoose from "mongoose";
import createApp from "../app.js";
import { DEV_SEED_PASSWORD, loadEnv, TEST_DB_NAME } from "../env.js";
import { seedMissingUsers } from "../Kambaz/Users/dao.js";
import UserModel from "../Kambaz/Users/model.js";
import PostModel from "../Kambaz/Pazza/Posts/model.js";
import AnswerModel from "../Kambaz/Pazza/Answers/model.js";
import FollowupModel from "../Kambaz/Pazza/Followups/model.js";
import FolderModel from "../Kambaz/Pazza/Folders/model.js";
import CourseSettingsModel from "../Kambaz/Pazza/CourseSettings/model.js";

loadEnv();
const uri = process.env.MONGO_CONNECTION_STRING;
if (!uri) {
  console.error("MONGO_CONNECTION_STRING is not set. Add it to webdev-server/.env.");
  process.exit(1);
}

// Hides credentials in anything printed: user:pass in any mongodb URI, and the
// raw username/password wherever else they appear.
function maskSecrets(text) {
  let masked = String(text).replace(/(mongodb(?:\+srv)?:\/\/)[^@/\s]+@/g, "$1***:***@");
  const creds = uri.match(/^mongodb(?:\+srv)?:\/\/([^@/]+)@/)?.[1].split(":") ?? [];
  for (const secret of creds.map(decodeURIComponent).filter((s) => s.length >= 3)) {
    masked = masked.split(secret).join("***");
  }
  return masked;
}

function assertTestDb() {
  const name = mongoose.connection.db?.databaseName;
  if (name !== TEST_DB_NAME) {
    throw new Error(`Refusing to modify database "${name}". Only ${TEST_DB_NAME} is allowed.`);
  }
}

async function clearTestDb() {
  assertTestDb();
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) await collection.deleteMany({});
}

async function dropTestDb() {
  assertTestDb();
  await mongoose.connection.dropDatabase();
}

// ---------------------------------------------------------------- harness
const results = [];
function check(area, name, expected, actual, pass = String(expected) === String(actual)) {
  results.push({ area, name, expected: String(expected), actual: String(actual), pass: !!pass });
}
const checkStatus = (area, name, res, status) =>
  check(area, name, status, res.status + (res.status !== status ? ` ${JSON.stringify(res.data)}` : ""), res.status === status);

let baseUrl;
class Client {
  constructor(label) {
    this.label = label;
    this.cookie = null;
  }
  async req(method, path, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookie) headers.cookie = this.cookie;
    const res = await fetch(baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookies = res.headers.getSetCookie();
    if (setCookies.length) this.cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data, setCookie: setCookies.length > 0 };
  }
  get = (p) => this.req("GET", p);
  post = (p, b) => this.req("POST", p, b ?? {});
  put = (p, b) => this.req("PUT", p, b ?? {});
  patch = (p, b) => this.req("PATCH", p, b ?? {});
  del = (p) => this.req("DELETE", p);
  signin = (username, password = DEV_SEED_PASSWORD) => this.post("/api/users/signin", { username, password });
}

const pazza = (cid) => `/api/courses/${cid}/pazza`;
const C1 = "1234"; // u1..u6 enrolled, u5 is FACULTY, u4/u6 are TA
const C2 = "2345"; // u5, u7..u12 enrolled
const html = (text) => `<p>${text}</p>`;
const sortedJson = (obj) => JSON.stringify(Object.fromEntries(Object.entries(obj ?? {}).sort()));

// ---------------------------------------------------------------- tests
async function run(appOptions) {
  const anon = new Client("anon");
  const tony = new Client("tony u1 STUDENT"); // post author
  const bruce = new Client("bruce u2 STUDENT"); // recipient
  const steve = new Client("steve u3 STUDENT"); // non-recipient
  const natasha = new Client("natasha u4 TA");
  const faculty = new Client("cristiano u5 FACULTY");
  const novak = new Client("novak u7 STUDENT, course 2345 only");

  // Health (no session, no database)
  let r = await anon.get("/health");
  check("Health", "GET /health -> 200 {ok:true}", '200 {"ok":true}', `${r.status} ${JSON.stringify(r.data)}`);
  check("Health", "GET /health sets no session cookie", false, Boolean(r.setCookie));

  // Auth
  r = await anon.get(`${pazza(C1)}/folders`);
  checkStatus("Auth", "Not signed in -> 401", r, 401);
  r = await tony.signin("tony", "wrong");
  checkStatus("Auth", "Wrong password -> 401", r, 401);
  r = await tony.signin("tony");
  checkStatus("Auth", "Student signs in", r, 200);
  check("Auth", "Sign-in response hides password", "no password field", "password" in (r.data ?? {}) ? "has password" : "no password field");
  r = await tony.post("/api/users/profile");
  check("Auth", "Profile returns session user", "u1 STUDENT", `${r.data?._id} ${r.data?.role}`);
  for (const [client, username] of [[bruce, "bruce"], [steve, "steve"], [natasha, "natasha"], [faculty, "cristiano"], [novak, "novak"]]) {
    r = await client.signin(username);
    if (r.status !== 200) checkStatus("Auth", `Sign in ${username}`, r, 200);
  }
  const stored = await UserModel.findById("u1").select("+password").lean();
  check("Auth", "Passwords stored hashed in Mongo", "scrypt$...", stored?.password?.startsWith("scrypt$") ? "scrypt$..." : stored?.password);
  check("Auth", "Re-running seed adds nothing (ids stable)", 0, await seedMissingUsers(DEV_SEED_PASSWORD));

  r = await anon.post("/api/users/signup", { username: "newbie", password: "pw", role: "FACULTY" });
  check("Auth", "Signup ignores role in body", "201 STUDENT", `${r.status} ${r.data?.role}`);
  const newbie = anon; // now signed in as newbie
  r = await newbie.get(`${pazza(C1)}/folders`);
  checkStatus("Access", "Signed-up user not enrolled -> 403", r, 403);

  // Course access
  r = await novak.get(`${pazza(C1)}/folders`);
  checkStatus("Access", "Student from another course -> 403", r, 403);
  r = await faculty.get(`${pazza("9999")}/folders`);
  checkStatus("Access", "Course that doesn't exist -> 404", r, 404);
  r = await faculty.get(`${pazza(C1)}/nope`);
  checkStatus("Access", "Unknown Pazza route -> JSON 404", r, 404);

  // Folders
  const firstLoads = await Promise.all([tony, bruce, steve].map((c) => c.get(`${pazza(C1)}/folders`)));
  check("Folders", "3 concurrent first GETs each see 11 folders", "11,11,11", firstLoads.map((x) => x.data?.length).join(","));
  check("Folders", "Concurrent first GETs seed only once in Mongo", 11, await FolderModel.countDocuments({ course: C1 }));
  check("Folders", "Seeding sets the persisted foldersSeeded flag", true,
    (await CourseSettingsModel.findOne({ course: C1 }).lean())?.foldersSeeded);
  r = firstLoads[0];
  const defaultNames = "hw1,hw2,hw3,hw4,hw5,hw6,office_hours,exam,project,logistics,other";
  check("Folders", "First GET seeds defaults in order", defaultNames, (r.data ?? []).map((f) => f.name).join(","));
  const folders = Object.fromEntries((r.data ?? []).map((f) => [f.name, f._id]));
  r = await steve.get(`${pazza(C1)}/folders`);
  check("Folders", "Second GET doesn't re-seed", 11, r.data?.length);

  r = await tony.post(`${pazza(C1)}/folders`, { name: "lecture" });
  checkStatus("Folders", "Student create folder -> 403", r, 403);
  r = await tony.put(`${pazza(C1)}/folders/${folders.hw1}`, { name: "x" });
  checkStatus("Folders", "Student rename folder -> 403", r, 403);
  r = await tony.del(`${pazza(C1)}/folders/${folders.hw1}`);
  checkStatus("Folders", "Student delete folder -> 403", r, 403);
  r = await natasha.post(`${pazza(C1)}/folders`, { name: "lecture" });
  checkStatus("Folders", "TA create folder -> 403 (TA = student)", r, 403);

  r = await faculty.post(`${pazza(C1)}/folders`, { name: "  lecture  " });
  check("Folders", "Faculty creates folder (name trimmed)", "201 lecture", `${r.status} ${r.data?.name}`);
  const lectureId = r.data?._id;
  r = await faculty.post(`${pazza(C1)}/folders`, { name: "lecture" });
  checkStatus("Folders", "Duplicate folder name -> 409", r, 409);
  r = await faculty.post(`${pazza(C1)}/folders`, { name: "   " });
  checkStatus("Folders", "Blank folder name -> 400", r, 400);
  r = await faculty.put(`${pazza(C1)}/folders/${lectureId}`, { name: "lectures" });
  check("Folders", "Faculty renames folder", "200 lectures", `${r.status} ${r.data?.name}`);
  r = await faculty.put(`${pazza(C1)}/folders/${lectureId}`, { name: "hw1" });
  checkStatus("Folders", "Rename onto existing name -> 409", r, 409);
  r = await faculty.put(`${pazza(C1)}/folders/not-an-id`, { name: "x" });
  checkStatus("Folders", "Bad folder id -> 400", r, 400);
  r = await faculty.put(`${pazza(C1)}/folders/${new mongoose.Types.ObjectId()}`, { name: "x" });
  checkStatus("Folders", "Missing folder -> 404", r, 404);

  r = await faculty.get(`${pazza(C2)}/folders`);
  const c2Folder = r.data?.[0]?._id;

  // Post validation
  const base = { type: "question", postTo: "class", folders: [folders.hw1], summary: "How do I start hw1?", details: html("Where is the starter code for hw1?") };
  const invalid = [
    ["Missing summary -> 400", { ...base, summary: undefined }],
    ["Summary over 100 chars -> 400", { ...base, summary: "x".repeat(101) }],
    ["No folders -> 400", { ...base, folders: [] }],
    ["Folder from another course -> 400", { ...base, folders: [c2Folder] }],
    ["Invalid folder id -> 400", { ...base, folders: ["abc"] }],
    ["Empty rich text details -> 400", { ...base, details: "<p><br></p>" }],
    ["Bad type -> 400", { ...base, type: "poll" }],
    ["Recipients with postTo class -> 400", { ...base, recipients: ["u2"] }],
    ["Individuals with no recipients -> 400", { ...base, postTo: "individuals", recipients: [] }],
    ["Recipient not enrolled in course -> 400", { ...base, postTo: "individuals", recipients: ["u7"] }],
  ];
  for (const [name, body] of invalid) {
    r = await tony.post(`${pazza(C1)}/posts`, body);
    checkStatus("Posts", name, r, 400);
  }
  r = await tony.post(`${pazza(C1)}/posts`, { ...base, summary: "y".repeat(100) });
  checkStatus("Posts", "Summary of exactly 100 chars -> 201", r, 201);
  const p100 = r.data?._id;

  // Create posts
  r = await tony.post(`${pazza(C1)}/posts`, { ...base, author: "u5", course: C2 });
  check("Posts", "Create ignores author/course in body", `201 u1 ${C1}`, `${r.status} ${r.data?.author} ${r.data?.course}`);
  const p1 = r.data?._id;
  r = await tony.post(`${pazza(C1)}/posts`, { ...base, folders: [folders.hw2], postTo: "individuals", recipients: ["u2", "u2"], summary: "Private question", details: html("secret") });
  check("Posts", "Individuals post created, recipients deduped", "201 u2", `${r.status} ${r.data?.recipients?.join(",")}`);
  const pPrivate = r.data?._id;
  r = await bruce.post(`${pazza(C1)}/posts`, { ...base, type: "note", summary: "Note about lab", details: html("Remember the lab") });
  const pNote = r.data?._id;
  r = await steve.post(`${pazza(C1)}/posts`, { ...base, folders: [folders.exam], summary: "Exam room?", details: html("Which room is the exam in?") });
  const pSteve = r.data?._id;

  // Visibility
  r = await steve.get(`${pazza(C1)}/posts`);
  check("Visibility", "Non-recipient list hides individuals post", false, (r.data ?? []).some((p) => p._id === pPrivate));
  r = await steve.get(`${pazza(C1)}/posts/${pPrivate}`);
  checkStatus("Visibility", "Non-recipient GET individuals post -> 404", r, 404);
  r = await steve.post(`${pazza(C1)}/posts/${pPrivate}/answers`, { content: html("peek") });
  checkStatus("Visibility", "Non-recipient answer on it -> 404", r, 404);
  r = await steve.post(`${pazza(C1)}/posts/${pPrivate}/followups`, { content: html("peek") });
  checkStatus("Visibility", "Non-recipient followup on it -> 404", r, 404);
  r = await steve.put(`${pazza(C1)}/posts/${pPrivate}`, { summary: "hijack" });
  checkStatus("Visibility", "Non-recipient edit it -> 404", r, 404);
  r = await bruce.get(`${pazza(C1)}/posts/${pPrivate}`);
  checkStatus("Visibility", "Recipient can GET it", r, 200);
  r = await bruce.get(`${pazza(C1)}/posts`);
  check("Visibility", "Recipient list includes it", true, (r.data ?? []).some((p) => p._id === pPrivate));
  r = await faculty.get(`${pazza(C1)}/posts`);
  check("Visibility", "Faculty list includes it", true, (r.data ?? []).some((p) => p._id === pPrivate));

  // Views
  await steve.get(`${pazza(C1)}/posts/${p1}`);
  await steve.get(`${pazza(C1)}/posts/${p1}`);
  r = await steve.get(`${pazza(C1)}/posts/${p1}`);
  check("Views", "Same user opening 3 times counts once", 1, r.data?.viewCount);
  await bruce.get(`${pazza(C1)}/posts/${p1}`);
  r = await bruce.get(`${pazza(C1)}/posts/${p1}`);
  check("Views", "Second user adds one view", 2, r.data?.viewCount);
  check("Views", "Detail response doesn't expose viewedBy", false, "viewedBy" in (r.data ?? {}));
  const beforeView = (await PostModel.findById(p1).lean()).updatedAt.getTime();
  await natasha.get(`${pazza(C1)}/posts/${p1}`);
  const afterView = (await PostModel.findById(p1).lean()).updatedAt.getTime();
  check("Views", "Viewing doesn't change updatedAt", beforeView, afterView);
  r = await steve.get(`${pazza(C1)}/posts`);
  const steveList = new Map((r.data ?? []).map((p) => [p._id, p]));
  check("Views", "List isRead true after opening", true, steveList.get(p1)?.isRead);
  check("Views", "List isRead false when never opened", false, steveList.get(pNote)?.isRead);
  check("Views", "Own post counts as read", true, steveList.get(pSteve)?.isRead);
  check("Views", "Own post not counted as a view", 0, steveList.get(pSteve)?.viewCount);

  // List shape, order, search, folder filter
  const first = (r.data ?? [])[0] ?? {};
  check("List", "Newest first", pSteve, first._id);
  check("List", "Item has authorName, folders, viewCount, answered, isRead", "Steve Rogers|true",
    `${first.authorName}|${["folders", "viewCount", "answered", "isRead"].every((k) => k in first)}`);
  check("List", "authorRole: student author -> student", "student", first.authorRole);
  check("List", "Snippet is the details as plain text", "Which room is the exam in?", first.snippet);
  check("List", "details field is unchanged raw HTML", "<p>Which room is the exam in?</p>", first.details);
  // Temporary posts for authorRole/snippet, removed again so later counts hold.
  const rawMarkup = '<p>Hi <b>bold</b> &amp; Tom&#39;s <script>alert(1)</script>&lt;ok&gt;</p><p>  done </p>';
  const extra = {
    ta: await natasha.post(`${pazza(C1)}/posts`, { ...base, summary: "TA post", details: html("from a TA") }),
    faculty: await faculty.post(`${pazza(C1)}/posts`, { ...base, summary: "Faculty post", details: html("from faculty") }),
    markup: await steve.post(`${pazza(C1)}/posts`, { ...base, summary: "Markup", details: rawMarkup }),
    long: await steve.post(`${pazza(C1)}/posts`, { ...base, summary: "Long", details: `<p><i>${"word ".repeat(100)}</i></p>` }),
  };
  r = await steve.get(`${pazza(C1)}/posts`);
  const listById = new Map((r.data ?? []).map((p) => [p._id, p]));
  const item = (key) => listById.get(extra[key].data?._id) ?? {};
  check("List", "authorRole: TA author -> student", "student", item("ta").authorRole);
  check("List", "authorRole: faculty author -> instructor", "instructor", item("faculty").authorRole);
  check("List", "Snippet strips <script>/<b>, decodes entities", "Hi bold & Tom's <ok> done", item("markup").snippet);
  check("List", "Snippet has no script/bold markup", false, /<\/?(script|b)\b|alert/i.test(item("markup").snippet ?? ""));
  check("List", "Raw details still holds the markup", true, item("markup").details === rawMarkup);
  check("List", "Long snippet is 160 chars with no tags", "160 false",
    `${[...(item("long").snippet ?? "")].length} ${/<[a-z/]/i.test(item("long").snippet ?? "")}`);
  for (const key of Object.keys(extra)) await PostModel.deleteOne({ _id: extra[key].data?._id });
  r = await steve.get(`${pazza(C1)}/posts?q=${encodeURIComponent("exam ROOM")}`);
  check("List", "?q matches summary, case-insensitive", pSteve, (r.data ?? []).map((p) => p._id).join(","));
  r = await steve.get(`${pazza(C1)}/posts?q=starter`);
  check("List", "?q matches details", [p100, p1].sort().join(","), (r.data ?? []).map((p) => p._id).sort().join(","));
  r = await steve.get(`${pazza(C1)}/posts?q=secret`);
  check("List", "?q doesn't leak hidden posts", 0, r.data?.length);
  r = await steve.get(`${pazza(C1)}/posts?q=${encodeURIComponent("(.*")}`);
  check("List", "?q with regex characters is safe", "200 0", `${r.status} ${r.data?.length}`);
  r = await steve.get(`${pazza(C1)}/posts?folder=${folders.exam}`);
  check("List", "?folder filters", pSteve, (r.data ?? []).map((p) => p._id).join(","));
  r = await steve.get(`${pazza(C1)}/posts?folder=bad`);
  checkStatus("List", "?folder with bad id -> 400", r, 400);

  // Answers
  r = await tony.post(`${pazza(C1)}/posts/${p1}/answers`, { content: html("student answer"), kind: "instructor" });
  check("Answers", "Student answer saved as student (body kind ignored)", "201 student", `${r.status} ${r.data?.kind}`);
  const aTony = r.data?._id;
  r = await faculty.post(`${pazza(C1)}/posts/${p1}/answers`, { content: html("instructor answer"), kind: "student" });
  check("Answers", "Faculty answer saved as instructor", "201 instructor", `${r.status} ${r.data?.kind}`);
  const aFaculty = r.data?._id;
  r = await natasha.post(`${pazza(C1)}/posts/${p1}/answers`, { content: html("ta answer") });
  check("Answers", "TA answer saved as student", "201 student", `${r.status} ${r.data?.kind}`);
  const dbKinds = (await AnswerModel.find({ post: p1 }).sort({ createdAt: 1 }).lean()).map((a) => a.kind).join(",");
  check("Answers", "Kinds as stored in Mongo", "student,instructor,student", dbKinds);
  r = await tony.post(`${pazza(C1)}/posts/${p1}/answers`, { content: "<p> </p>" });
  checkStatus("Answers", "Empty answer -> 400", r, 400);
  r = await steve.put(`${pazza(C1)}/posts/${p1}/answers/${aTony}`, { content: html("edit") });
  checkStatus("Answers", "Non-author student edit -> 403", r, 403);
  r = await steve.del(`${pazza(C1)}/posts/${p1}/answers/${aTony}`);
  checkStatus("Answers", "Non-author student delete -> 403", r, 403);
  r = await tony.put(`${pazza(C1)}/posts/${p1}/answers/${aTony}`, { content: html("edited"), kind: "instructor" });
  check("Answers", "Author edits own answer, kind unchanged", "200 student", `${r.status} ${r.data?.kind}`);
  r = await faculty.put(`${pazza(C1)}/posts/${p1}/answers/${aTony}`, { content: html("fixed by faculty") });
  checkStatus("Answers", "Faculty edits a student answer", r, 200);
  r = await tony.put(`${pazza(C1)}/posts/${p1}/answers/bad`, { content: html("x") });
  checkStatus("Answers", "Bad answer id -> 400", r, 400);
  r = await tony.put(`${pazza(C1)}/posts/${pSteve}/answers/${aTony}`, { content: html("x") });
  checkStatus("Answers", "Answer id under the wrong post -> 404", r, 404);
  r = await steve.get(`${pazza(C1)}/posts`);
  check("Answers", "List answered flag", "true/false", `${(r.data ?? []).find((p) => p._id === p1)?.answered}/${(r.data ?? []).find((p) => p._id === pSteve)?.answered}`);

  // Followups
  r = await steve.post(`${pazza(C1)}/posts/${p1}/followups`, { content: html("top level") });
  check("Followups", "Top-level followup", "201 null false", `${r.status} ${r.data?.parent} ${r.data?.resolved}`);
  const fTop = r.data?._id;
  r = await bruce.post(`${pazza(C1)}/posts/${p1}/followups`, { content: html("reply"), parent: fTop });
  check("Followups", "Reply with parent", `201 ${fTop}`, `${r.status} ${r.data?.parent}`);
  const fReply = r.data?._id;
  r = await tony.post(`${pazza(C1)}/posts/${p1}/followups`, { content: html("reply to reply"), parent: fReply });
  checkStatus("Followups", "Reply to a reply", r, 201);
  const fOther = (await steve.post(`${pazza(C1)}/posts/${pSteve}/followups`, { content: html("other post") })).data?._id;
  r = await tony.post(`${pazza(C1)}/posts/${p1}/followups`, { content: html("x"), parent: fOther });
  checkStatus("Followups", "Parent from a different post -> 400", r, 400);
  r = await tony.post(`${pazza(C1)}/posts/${p1}/followups`, { content: html("x"), parent: "nope" });
  checkStatus("Followups", "Malformed parent id -> 400", r, 400);
  r = await steve.get(`${pazza(C1)}/posts/${p1}`);
  const tree = r.data?.followups ?? [];
  check("Followups", "GET post nests replies", "1/1/1/0",
    `${tree.length}/${tree[0]?.replies?.length}/${tree[0]?.replies?.[0]?.replies?.length}/${tree[0]?.replies?.[0]?.replies?.[0]?.replies?.length}`);
  check("Followups", "GET post includes answers with names", "3 Tony Stark", `${r.data?.answers?.length} ${r.data?.answers?.[0]?.authorName}`);

  r = await bruce.patch(`${pazza(C1)}/posts/${p1}/followups/${fReply}/resolved`);
  checkStatus("Followups", "Resolve a reply -> 400", r, 400);
  r = await bruce.patch(`${pazza(C1)}/posts/${p1}/followups/${fTop}/resolved`);
  checkStatus("Followups", "Resolve someone else's thread -> 403", r, 403);
  r = await steve.patch(`${pazza(C1)}/posts/${p1}/followups/${fTop}/resolved`);
  check("Followups", "Thread author toggles resolved on", true, r.data?.resolved);
  r = await steve.patch(`${pazza(C1)}/posts/${p1}/followups/${fTop}/resolved`);
  check("Followups", "Toggle again turns it off", false, r.data?.resolved);
  r = await faculty.patch(`${pazza(C1)}/posts/${p1}/followups/${fTop}/resolved`);
  check("Followups", "Faculty can toggle any thread", true, r.data?.resolved);
  r = await tony.put(`${pazza(C1)}/posts/${p1}/followups/${fTop}`, { content: html("edit") });
  checkStatus("Followups", "Non-author edit followup -> 403", r, 403);
  r = await steve.put(`${pazza(C1)}/posts/${p1}/followups/${fTop}`, { content: html("edited") });
  checkStatus("Followups", "Author edits followup", r, 200);

  // Cross-course isolation (faculty is enrolled in both courses)
  r = await faculty.get(`${pazza(C2)}/posts/${p1}`);
  checkStatus("Isolation", "Course A post via course B URL -> 404", r, 404);
  r = await faculty.put(`${pazza(C2)}/posts/${p1}`, { summary: "moved" });
  checkStatus("Isolation", "Edit course A post via course B -> 404", r, 404);
  r = await faculty.del(`${pazza(C2)}/posts/${p1}`);
  checkStatus("Isolation", "Delete course A post via course B -> 404", r, 404);
  r = await faculty.post(`${pazza(C2)}/posts/${p1}/answers`, { content: html("x") });
  checkStatus("Isolation", "Answer course A post via course B -> 404", r, 404);
  r = await faculty.put(`${pazza(C2)}/posts/${p1}/answers/${aFaculty}`, { content: html("x") });
  checkStatus("Isolation", "Edit course A answer via course B -> 404", r, 404);
  r = await faculty.patch(`${pazza(C2)}/posts/${p1}/followups/${fTop}/resolved`);
  checkStatus("Isolation", "Resolve course A followup via course B -> 404", r, 404);
  r = await faculty.put(`${pazza(C2)}/folders/${folders.hw1}`, { name: "stolen" });
  checkStatus("Isolation", "Rename course A folder via course B -> 404", r, 404);
  r = await faculty.del(`${pazza(C2)}/folders/${lectureId}`);
  checkStatus("Isolation", "Delete course A folder via course B -> 404", r, 404);
  r = await faculty.get(`${pazza(C2)}/posts`);
  check("Isolation", "Course B list has no course A posts", 0, r.data?.length);
  r = await novak.post(`${pazza(C1)}/posts/${p1}/answers`, { content: html("x") });
  checkStatus("Isolation", "Non-enrolled student answer -> 403", r, 403);

  // Post edit / permissions
  r = await steve.put(`${pazza(C1)}/posts/${p1}`, { summary: "hijack" });
  checkStatus("Posts", "Non-author student edit post -> 403", r, 403);
  r = await steve.del(`${pazza(C1)}/posts/${p1}`);
  checkStatus("Posts", "Non-author student delete post -> 403", r, 403);
  r = await tony.put(`${pazza(C1)}/posts/${p1}`, { summary: "How do I start hw1? (edited)" });
  check("Posts", "Author edits own post", "200 How do I start hw1? (edited)", `${r.status} ${r.data?.summary}`);
  r = await tony.put(`${pazza(C1)}/posts/${p1}`, { recipients: ["u2"] });
  checkStatus("Posts", "Edit adds recipients to class post -> 400", r, 400);
  r = await tony.put(`${pazza(C1)}/posts/${p1}`, { summary: "z".repeat(101) });
  checkStatus("Posts", "Edit summary over 100 -> 400", r, 400);
  r = await faculty.put(`${pazza(C1)}/posts/${pNote}`, { folders: [folders.hw1, folders.hw3] });
  check("Posts", "Faculty edits a student's post", "200 2", `${r.status} ${r.data?.folders?.length}`);
  r = await tony.put(`${pazza(C1)}/posts/${pPrivate}`, { postTo: "class" });
  check("Posts", "Switching to class clears recipients", "200 0", `${r.status} ${r.data?.recipients?.length}`);
  r = await tony.put(`${pazza(C1)}/posts/${pPrivate}`, { postTo: "individuals", recipients: ["u2"] });
  check("Posts", "Switching back to individuals", "200 u2", `${r.status} ${r.data?.recipients?.join(",")}`);

  // Stats: hard-coded expectations plus an independent recount from raw documents.
  const expectStats = async (client, userId, isFaculty) => {
    const posts = await PostModel.find({ course: C1 }).lean();
    const visible = posts.filter((p) => isFaculty || p.postTo === "class" || p.author === userId || p.recipients.includes(userId));
    const answers = await AnswerModel.find({ post: { $in: visible.map((p) => p._id) } }).lean();
    const answeredIds = new Set(answers.map((a) => String(a.post)));
    return {
      totalPosts: visible.length,
      unreadCount: visible.filter((p) => p.author !== userId && !p.viewedBy.includes(userId)).length,
      unansweredCount: visible.filter((p) => p.type === "question" && !answeredIds.has(String(p._id))).length,
      studentResponseCount: answers.filter((a) => a.kind === "student").length,
      instructorResponseCount: answers.filter((a) => a.kind === "instructor").length,
      enrolledCount: 6,
    };
  };
  for (const [client, userId, isFaculty] of [[steve, "u3", false], [bruce, "u2", false], [faculty, "u5", true]]) {
    r = await client.get(`${pazza(C1)}/stats`);
    check("Stats", `Stats for ${client.label} match a recount`, sortedJson(await expectStats(client, userId, isFaculty)), sortedJson(r.data));
  }
  r = await steve.get(`${pazza(C1)}/stats`);
  check("Stats", "Steve: 4 visible posts (private one hidden)", 4, r.data?.totalPosts);
  r = await faculty.get(`${pazza(C1)}/stats`);
  check("Stats", "Faculty: 5 posts, 2 student + 1 instructor answers", "5 2 1", `${r.data?.totalPosts} ${r.data?.studentResponseCount} ${r.data?.instructorResponseCount}`);
  r = await faculty.get(`${pazza(C2)}/stats`);
  check("Stats", "Course 2345 stats are separate", "0 7", `${r.data?.totalPosts} ${r.data?.enrolledCount}`);

  // Folder delete guard
  r = await faculty.del(`${pazza(C1)}/folders/${folders.hw1}`);
  check("Folders", "Delete folder in use -> 409 with count", "409 3", `${r.status} ${r.data?.count}`);
  r = await faculty.del(`${pazza(C1)}/folders/${lectureId}`);
  checkStatus("Folders", "Delete unused folder -> 204", r, 204);

  // Seed once: course 2345 has its defaults (seeded above) and no posts.
  r = await faculty.get(`${pazza(C2)}/folders`);
  const c2Folders = r.data ?? [];
  const c2Deletes = await Promise.all(c2Folders.map((f) => faculty.del(`${pazza(C2)}/folders/${f._id}`)));
  check("Seed once", "Faculty deletes all 11 folders in 2345", "11 x 204",
    `${c2Deletes.filter((x) => x.status === 204).length} x 204`);
  r = await faculty.get(`${pazza(C2)}/folders`);
  check("Seed once", "GET after deleting all -> 0 folders, no re-seed", "200 0", `${r.status} ${r.data?.length}`);
  r = await novak.get(`${pazza(C2)}/folders`);
  check("Seed once", "Still 0 on later GETs by another user", 0, r.data?.length);
  check("Seed once", "0 folders in Mongo for 2345", 0, await FolderModel.countDocuments({ course: C2 }));
  r = await faculty.post(`${pazza(C2)}/folders`, { name: "general" });
  checkStatus("Seed once", "Faculty can still create a folder", r, 201);
  r = await faculty.get(`${pazza(C2)}/folders`);
  check("Seed once", "List shows only that folder", "general", (r.data ?? []).map((f) => f.name).join(","));
  // A course with folders but no flag (e.g. created before the flag existed)
  // is marked seeded without adding defaults.
  await CourseSettingsModel.deleteOne({ course: C2 });
  r = await faculty.get(`${pazza(C2)}/folders`);
  check("Seed once", "Folders but no flag -> marked, not topped up", "general true",
    `${(r.data ?? []).map((f) => f.name).join(",")} ${(await CourseSettingsModel.findOne({ course: C2 }).lean())?.foldersSeeded}`);

  // Deletes and cascades
  r = await steve.del(`${pazza(C1)}/posts/${p1}/followups/${fTop}`);
  checkStatus("Cascade", "Author deletes top-level followup", r, 204);
  check("Cascade", "Its replies are deleted too", 0, await FollowupModel.countDocuments({ post: p1 }));
  r = await tony.del(`${pazza(C1)}/posts/${p1}/answers/${aTony}`);
  checkStatus("Cascade", "Author deletes own answer", r, 204);
  await steve.post(`${pazza(C1)}/posts/${p1}/followups`, { content: html("again") });
  r = await tony.del(`${pazza(C1)}/posts/${p1}`);
  checkStatus("Cascade", "Author deletes own post", r, 204);
  check("Cascade", "Post's answers and followups removed",
    "0 0", `${await AnswerModel.countDocuments({ post: p1 })} ${await FollowupModel.countDocuments({ post: p1 })}`);
  check("Cascade", "Other posts' followups untouched", 1, await FollowupModel.countDocuments({ post: pSteve }));
  r = await tony.get(`${pazza(C1)}/posts/${p1}`);
  checkStatus("Cascade", "Deleted post -> 404", r, 404);
  r = await faculty.del(`${pazza(C1)}/posts/${pSteve}`);
  checkStatus("Cascade", "Faculty deletes a student's post", r, 204);

  // Sessions live in Mongo, so a fresh app instance (a restart) still knows the user.
  const restarted = createApp(appOptions);
  const restartedServer = restarted.listen(0);
  const previousBase = baseUrl;
  baseUrl = `http://127.0.0.1:${restartedServer.address().port}`;
  r = await tony.post("/api/users/profile");
  check("Sessions", "Session survives a server restart", "200 u1", `${r.status} ${r.data?._id}`);
  r = await tony.post("/api/users/signout");
  checkStatus("Sessions", "Sign out", r, 200);
  r = await tony.get(`${pazza(C1)}/folders`);
  checkStatus("Sessions", "After sign out -> 401", r, 401);
  restartedServer.close();
  baseUrl = previousBase;
}

// ---------------------------------------------------------------- main
let server;
let exitCode = 0;
try {
  await mongoose.connect(uri, { dbName: TEST_DB_NAME, serverSelectionTimeoutMS: 15000 });
} catch (err) {
  console.error(`Could not connect to MongoDB: ${maskSecrets(`${err.name} ${err.code ?? ""}: ${err.message}`)}`);
  console.error(`Connection string: ${maskSecrets(uri)}`);
  console.error("Check MONGO_CONNECTION_STRING in .env");
  console.error("and that this machine's IP is allowed in Atlas Network Access. Nothing was modified.");
  process.exit(1);
}
try {
  assertTestDb();
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  await clearTestDb();
  // Always the dev password here, whatever SEED_PASSWORD is in .env.
  await seedMissingUsers(DEV_SEED_PASSWORD);

  const appOptions = {
    mongoClient: mongoose.connection.getClient(),
    dbName: TEST_DB_NAME,
    clientUrls: ["http://localhost:3000"],
    sessionSecret: "pazza-verify-secret",
    production: false,
  };
  server = createApp(appOptions).listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  console.log(`Testing against database "${mongoose.connection.db.databaseName}" at ${baseUrl}\n`);

  await run(appOptions);
} catch (err) {
  console.error("Verification crashed:", err);
  exitCode = 1;
} finally {
  server?.close();
  await dropTestDb();
  await mongoose.disconnect();
}

const pad = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
console.log(`${pad("Area", 11)} ${pad("Test", 52)} ${pad("Expected", 26)} ${pad("Actual", 26)} Result`);
for (const t of results) {
  console.log(`${pad(t.area, 11)} ${pad(t.name, 52)} ${pad(t.expected, 26)} ${pad(t.actual, 26)} ${t.pass ? "PASS" : "FAIL"}`);
}
const failed = results.filter((t) => !t.pass);
for (const t of failed) console.log(`\nFAIL ${t.area} / ${t.name}\n  expected: ${t.expected}\n  actual:   ${t.actual}`);
console.log(`\n${results.length - failed.length}/${results.length} passed. ${TEST_DB_NAME} dropped.`);
process.exit(exitCode || (failed.length ? 1 : 0));
