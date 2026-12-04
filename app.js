import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import session from "express-session";
import MongoStore from "connect-mongo";
import Hello from "./Hello.js";
import Lab5 from "./Lab5/index.js";
import Lab6Todos from "./Lab6/todos.js";
import CourseRoutes from "./Kambaz/Courses/routes.js";
import ModuleRoutes from "./Kambaz/Modules/routes.js";
import AssignmentRoutes from "./Kambaz/Assignments/routes.js";
import EnrollmentRoutes from "./Kambaz/Enrollments/routes.js";
import UserRoutes from "./Kambaz/Users/routes.js";
import PazzaRoutes from "./Kambaz/Pazza/index.js";

const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

export default function createApp({ mongoClient, dbName, clientUrls, sessionSecret, production }) {
  const app = express();

  // Render terminates TLS at its proxy, so Express has to trust it for
  // secure cookies to be sent.
  if (production) app.set("trust proxy", 1);

  // For uptime checks and waking a sleeping free instance. Before CORS and the
  // session, so it never reads a cookie or touches the database.
  app.get("/health", (req, res) => res.json({ ok: true }));

  // Log every request that ends in a 404, whichever handler sent it, so the
  // method and path show up in the host's logs. Responses are untouched.
  app.use((req, res, next) => {
    res.on("finish", () => {
      if (res.statusCode === 404) console.log("404", req.method, req.originalUrl);
    });
    next();
  });

  app.use(cors({ credentials: true, origin: clientUrls }));
  app.use(express.json());
  app.use(
    session({
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      proxy: production,
      store: MongoStore.create({
        client: mongoClient,
        dbName,
        collectionName: "sessions",
        touchAfter: 24 * 60 * 60,
      }),
      cookie: {
        httpOnly: true,
        maxAge: TWO_WEEKS_MS,
        // Client (Vercel) and API (Render) are on different sites in production.
        sameSite: production ? "none" : "lax",
        secure: production,
      },
    })
  );

  app.get("/lab6/status", (req, res) => {
    const status = { mongo: mongoose.connection.readyState === 1 };
    if (!process.env.MONGO_CONNECTION_STRING) {
      status.note = "MONGO_CONNECTION_STRING not set";
    }
    res.json(status);
  });

  Lab6Todos(app);
  Hello(app);
  Lab5(app);
  CourseRoutes(app);
  ModuleRoutes(app);
  AssignmentRoutes(app);
  EnrollmentRoutes(app);
  UserRoutes(app);
  PazzaRoutes(app);

  app.use("/api", (req, res) => {
    res.status(404).json({ message: `Cannot ${req.method} ${req.originalUrl}` });
  });
  app.use(errorHandler);
  return app;
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Request body is not valid JSON" });
  }
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors ?? {}).map((e) => e.message);
    return res.status(400).json({ message: messages.join("; ") || err.message });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ message: `Invalid value for ${err.path}` });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: "A record with that value already exists" });
  }
  if (err.status >= 400 && err.status < 500 && err.expose) {
    return res.status(err.status).json({ message: err.message });
  }
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
}
