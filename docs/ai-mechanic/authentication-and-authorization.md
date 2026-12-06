# Authentication & Authorization (`docs/ai-mechanic/authentication-and-authorization.md`)

**Status:** DOCUMENTED — User accounts and login are **out of current frontend scope** (`REQUIRES USER APPROVAL` before introducing an auth provider/DB).

- **Current Boundary:** Garage, custom vehicles, and service history are stored locally in each user's browser `localStorage`. The AI service operates statelessly per request (with bounded in-memory session context keyed by sanitized `sessionId`).
- **Tool Authorization:** `get_vehicle_service_history` never accesses `localStorage` and only reads an explicitly passed `authorizedServiceHistory` slice filtered strictly to `vehicleId`.
- **Future Multi-User Requirement:** Before storing user records server-side, add verified JWT/session auth, server-side ownership checks (`record.userId === authUser.id`), password hashing (Argon2/bcrypt), and token-free logs.
