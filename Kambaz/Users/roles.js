// The single place that decides what a role can do in a course.
// TAs are treated as students for now; add "TA" here to change that.
const INSTRUCTOR_ROLES = new Set(["FACULTY"]);

export const isInstructor = (user) => INSTRUCTOR_ROLES.has(user?.role);

export const answerKindFor = (user) => (isInstructor(user) ? "instructor" : "student");
