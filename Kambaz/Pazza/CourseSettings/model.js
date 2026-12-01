import mongoose from "mongoose";
import schema from "./schema.js";

const model = mongoose.model("PazzaCourseSettingsModel", schema);
export default model;
