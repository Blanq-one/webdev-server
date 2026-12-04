import * as dao from "./dao.js";

const isNonEmptyString = (value) => typeof value === "string" && value.trim().length > 0;

// New session id on every sign-in to prevent session fixation.
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.currentUser = user;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

export default function UserRoutes(app) {
  const signup = async (req, res) => {
    const { username, password, firstName, lastName, email } = req.body ?? {};
    if (!isNonEmptyString(username) || !isNonEmptyString(password)) {
      return res.status(400).json({ message: "Username and password are required" });
    }
    if (await dao.findUserByUsername(username.trim())) {
      return res.status(409).json({ message: "Username already taken" });
    }
    const user = await dao.createUser({ username: username.trim(), password, firstName, lastName, email });
    await startSession(req, user);
    res.status(201).json(user);
  };

  // Creates a user without signing anyone in. Role is STUDENT unless TA is asked for;
  // anything else (FACULTY, ADMIN, ...) is ignored and becomes STUDENT.
  const createUser = async (req, res) => {
    const { username, password, firstName, lastName, email, role } = req.body ?? {};
    if (!isNonEmptyString(username) || !isNonEmptyString(password)) {
      return res.status(400).json({ message: "Username and password are required" });
    }
    if (await dao.findUserByUsername(username.trim())) {
      return res.status(409).json({ message: "Username already taken" });
    }
    const user = await dao.createUser({ username: username.trim(), password, firstName, lastName, email, role });
    res.status(201).json(user);
  };

  const signin = async (req, res) => {
    const { username, password } = req.body ?? {};
    if (!isNonEmptyString(username) || typeof password !== "string") {
      return res.status(400).json({ message: "Username and password are required" });
    }
    const user = await dao.findUserByCredentials(username.trim(), password);
    if (!user) {
      return res.status(401).json({ message: "Invalid username or password" });
    }
    await startSession(req, user);
    res.json(user);
  };

  const signout = (req, res, next) => {
    const { path, httpOnly, secure, sameSite } = req.session.cookie;
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie("connect.sid", { path, httpOnly, secure, sameSite });
      res.sendStatus(200);
    });
  };

  const profile = (req, res) => {
    const currentUser = req.session.currentUser;
    if (!currentUser) {
      return res.status(401).json({ message: "Not signed in" });
    }
    res.json(currentUser);
  };

  const findAllUsers = async (req, res) => {
    res.json(await dao.findUsers({ role: req.query.role, name: req.query.name }));
  };

  const findUserById = async (req, res) => {
    const user = await dao.findUserById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  };

  const updateUser = async (req, res) => {
    const user = await dao.updateUser(req.params.id, req.body);
    if (!user) return res.status(404).json({ message: "User not found" });
    // Keep the signed-in copy in step when someone edits their own profile.
    if (req.session.currentUser?._id === user._id) req.session.currentUser = user;
    res.json(user);
  };

  const deleteUser = async (req, res) => {
    const user = await dao.deleteUser(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  };

  app.get("/api/users", findAllUsers);
  app.post("/api/users", createUser);
  app.put("/api/users/:id", updateUser);
  app.delete("/api/users/:id", deleteUser);
  app.get("/api/users/:id", findUserById);
  app.post("/api/users/signup", signup);
  app.post("/api/users/signin", signin);
  app.post("/api/users/signout", signout);
  app.post("/api/users/profile", profile);
}
