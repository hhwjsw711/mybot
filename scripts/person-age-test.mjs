// Run with Node 24. Make the legacy payload by hand because new links clamp on write.
import assert from "node:assert/strict";
import { P_KEYS, clampPerson, defaultPerson, randomPerson, encodePerson, decodePerson } from "../src/person-params.ts";

for (const age of [0, 5, 20, 21, 22, 35, 100]) {
  const person = { ...defaultPerson(), age, hat: 2 };
  const legacy = Buffer.from([1, ...P_KEYS.map(k => person[k])]).toString("base64url");
  const expected = { ...person, age: Math.max(21, age) };
  assert.deepEqual(decodePerson(legacy), expected);
  assert.deepEqual(clampPerson(person), expected);
  assert.deepEqual(decodePerson(encodePerson(person)), expected);
}
assert.equal(randomPerson(() => 0).age, 21);
assert.equal(defaultPerson().age, 35);
console.log("Person age tests passed");
