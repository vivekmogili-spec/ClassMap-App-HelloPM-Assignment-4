# ClassMap Security Specification

## 1. Data Invariants
1. **Strict Ownership of Tests**: Only non-anonymous authenticated teachers (`sign_in_provider != 'anonymous'`) can create, list, or read `tests/{testId}`, and only when `teacherId == request.auth.uid`.
2. **Scoped Share Lookup**: Students never list `tests`. They look up test metadata via `shareCodes/{shareCode}` using `get` with the exact 6-character `[a-z0-9]{6}` code (`allow list: if false`). Creating a test and its `shareCodes/{shareCode}` document are atomically coupled via `existsAfter`.
3. **Attempt Isolation & Parent Integrity**: Every `attempts/{attemptId}` must reference an existing `tests/{testId}` and copy its exact `teacherId`. Real student attempts (`isSample == false`) can only be created by the student (`studentUid == request.auth.uid`) in `in_progress` state with `totalPoints == 0` and `finishedAt == null`. Sample attempts (`isSample == true`) can only be created and deleted by the owning teacher (`teacherId == request.auth.uid`).
4. **No Cross-Student Reads**: A student (`studentUid == request.auth.uid`) can read and list only their own attempts and responses. A teacher (`teacherId == request.auth.uid`) can read and list only attempts and responses belonging to their own tests.
5. **Terminal State Locking**: Once an attempt reaches `status == 'finished'`, it cannot be updated. Responses (`attempts/{attemptId}/responses/{orderId}`) are immutable once created (`allow update: if false`).
6. **Temporal & Score Integrity**: Server timestamps (`request.time`) are required on `createdAt`, `startedAt`, `finishedAt` (when finished), and `updatedAt`. `totalPoints` must strictly equal the sum of the four `topicScores` (`0..8` each, `0..32` total).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Test Creation**: `{ teacherId: "anon", name: "Unit 1", ... }` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Anonymous Student Creating a Test**: `sign_in_provider == 'anonymous'` attempting `create` on `/tests/t1` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Test**: Teacher A creates `/tests/t1` with `teacherId: "teacherB"` -> `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: Creating `/tests/t1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Creating `/tests/<1500-char-id>` or invalid characters `../etc` -> `PERMISSION_DENIED`.
6. **Student Listing All Tests**: Student calls `list` on `/tests` -> `PERMISSION_DENIED`.
7. **Student Listing All Share Codes**: Student calls `list` on `/shareCodes` -> `PERMISSION_DENIED`.
8. **Cross-Student Attempt Snooping**: Student B calls `get` or `list` on `/attempts` belonging to Student A -> `PERMISSION_DENIED`.
9. **Orphaned / Forged TeacherId on Attempt**: Student creates `/attempts/a1` with `testId: "realTest"` and `teacherId: "attackerUid"` -> `PERMISSION_DENIED`.
10. **Sample Flag Spoofing by Student**: Student creates `/attempts/a1` with `isSample: true` or pre-finished `status: "finished"` -> `PERMISSION_DENIED`.
11. **Terminal State Mutation**: Student attempts `update` on `/attempts/a1` after `status == "finished"` to inflate `topicScores` -> `PERMISSION_DENIED`.
12. **Response Answer Tampering & Score Manipulation**: Student attempts `update` on `/attempts/a1/responses/1` or creates `/attempts/a1/responses/99` with `points: 10` -> `PERMISSION_DENIED`.
