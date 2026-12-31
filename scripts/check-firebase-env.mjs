const v = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!v) {
  console.log("MISSING: FIREBASE_SERVICE_ACCOUNT is unset");
  process.exit(1);
}
console.log("length:", v.length);
console.log("char[0]:", JSON.stringify(v[0]));
console.log("char[1]:", JSON.stringify(v[1]));
console.log('starts with {"type":', v.startsWith('{"type"'));
try {
  const j = JSON.parse(v);
  console.log("parse OK — project_id:", j.project_id);
} catch (e) {
  console.log("parse FAILED:", e.message);
}