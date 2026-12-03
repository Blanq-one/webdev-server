import mongoose from "mongoose";
import Todo from "./model.js";

const notFound = (res, id) => res.status(404).json({ message: `Todo with id ${id} not found` });
const validId = (id) => mongoose.isValidObjectId(id);
const pick = ({ title, description, completed } = {}) =>
  Object.fromEntries(Object.entries({ title, description, completed }).filter(([, v]) => v !== undefined));

export default function Lab6Todos(app) {
  app.post("/lab6/todos", async (req, res) => {
    res.status(201).json(await Todo.create(pick(req.body)));
  });

  // Same ?completed=true|false filter as Lab 5; any other value returns everything.
  app.get("/lab6/todos", async (req, res) => {
    const { completed } = req.query;
    const filter = completed === "true" || completed === "false" ? { completed: completed === "true" } : {};
    res.json(await Todo.find(filter));
  });

  app.get("/lab6/todos/:id", async (req, res) => {
    const todo = validId(req.params.id) ? await Todo.findById(req.params.id) : null;
    if (!todo) return notFound(res, req.params.id);
    res.json(todo);
  });

  app.put("/lab6/todos/:id", async (req, res) => {
    const todo = validId(req.params.id)
      ? await Todo.findByIdAndUpdate(req.params.id, pick(req.body), { new: true, runValidators: true })
      : null;
    if (!todo) return notFound(res, req.params.id);
    res.json(todo);
  });

  app.delete("/lab6/todos/:id", async (req, res) => {
    const todo = validId(req.params.id) ? await Todo.findByIdAndDelete(req.params.id) : null;
    if (!todo) return notFound(res, req.params.id);
    res.json(todo);
  });
}
