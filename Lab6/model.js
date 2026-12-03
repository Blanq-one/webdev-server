import mongoose from "mongoose";

const todoSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    completed: { type: Boolean, default: false },
  },
  {
    collection: "lab6_todos",
    // Lab 5 todos expose `id`; keep that field so client code keeps working.
    toJSON: {
      versionKey: false,
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        return ret;
      },
    },
  }
);

export default mongoose.model("TodoModel", todoSchema);
