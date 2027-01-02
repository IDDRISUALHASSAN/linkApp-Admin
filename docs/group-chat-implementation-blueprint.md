# LinkApp Group Chat — Complete Implementation Blueprint

Status: **Blueprint only. No application source files are modified by this document.**

## 0. Scope and architectural gate

This blueprint covers the requested WhatsApp-style group system across the mobile client and backend:

- Group creation, membership, roles, invitations, approvals, privacy, messaging, media, notifications, lifecycle, and moderation.
- React Native + Expo + Expo Router frontend conventions.
- Node.js + Express + MongoDB/Mongoose + Socket.IO backend conventions.
- Existing JWT auth, AsyncStorage, Fetch API, Multer/Cloudinary, and Expo push infrastructure.

The current workspace is only `admin-web`, a React/Vite admin dashboard. It does not contain the LinkApp mobile app or backend. Therefore, every item below that references an existing private-message model, route, event, component, upload helper, or notification service must be validated against the actual LinkApp repositories before implementation. The current `admin-web` repository must not be used as the end-user chat implementation target.

### Required inputs before implementation

1. React Native/Expo client repository.
2. Node/Express backend repository.
3. The branch/environment containing current private messaging.
4. Existing test commands and local service dependencies.
5. Existing data-retention and media-deletion policy.

## 1. Target architecture

### 1.1 Reuse strategy

First inspect and reuse the existing:

- `Conversation` and `Message` persistence models.
- Message API/controller/service layer.
- Message list, composer, attachment picker, reply, reaction, deletion, read receipt, typing, and presence components.
- Socket.IO authentication, room, acknowledgement, reconnection, and error conventions.
- User search/contact selection and profile-image components.
- Cloudinary/Multer upload pipeline.
- Expo push token registration, notification preference, mute, and foreground/background handling.
- AsyncStorage auth/session helpers and Fetch wrapper.

Do not create `GroupMessage` if the current message model can safely support `conversationType: "group"` and `groupId`/conversation membership authorization. Use a separate message model only if the current schema or retention behavior makes reuse unsafe.

### 1.2 Recommended domain model

Use a `Conversation` with a group discriminator when compatible:

```js
Conversation {
  _id,
  type: "private" | "group",
  title,
  description,
  picture,
  ownerId,
  status: "active" | "closed" | "deleted",
  groupSettings: {
    editInfoBy: "everyone" | "admins",
    sendMessagesBy: "everyone" | "admins",
    addMembersBy: "everyone" | "admins",
    approveNewMembers: Boolean,
    invitationsEnabled: Boolean,
    readReceiptsEnabled: Boolean,
    forwardingPolicy: "allowed" | "warn" | "restricted",
    disappearingMessagesSeconds: 0 | 86400 | 604800 | 2592000
  },
  memberCount,
  lastMessageId,
  lastMessageAt,
  createdBy,
  createdAt,
  updatedAt
}
```

Use a separate membership collection to support role changes, leave/removal history, per-user state, and indexes:

```js
ConversationMember {
  _id,
  conversationId,
  userId,
  role: "owner" | "admin" | "member",
  status: "active" | "left" | "removed" | "banned",
  joinedAt,
  leftAt,
  removedAt,
  removedBy,
  lastReadMessageId,
  lastReadAt,
  mutedUntil,
  archivedAt,
  notificationMode: "all" | "mentions" | "muted"
}
```

Reuse the existing `Message` model if possible. Required group-compatible fields are:

```js
Message {
  _id,
  conversationId,
  senderId,
  type: "text" | "image" | "video" | "document" | "voice" | "system",
  body,
  attachments,
  replyToMessageId,
  reactions,
  deletedAt,
  deletedForEveryone,
  createdAt,
  expiresAt,
  systemEvent: {
    type,
    actorId,
    subjectUserId,
    metadata
  }
}
```

Invitation records should store only a hash of the token:

```js
GroupInvitation {
  _id,
  conversationId,
  tokenHash,
  createdBy,
  expiresAt,
  maxUses,
  uses,
  revokedAt,
  createdAt,
  updatedAt
}
```

Join requests should be separate from active membership:

```js
GroupJoinRequest {
  _id,
  conversationId,
  userId,
  invitationId,
  status: "pending" | "approved" | "rejected" | "cancelled",
  requestedAt,
  decidedAt,
  decidedBy,
  decisionReason
}
```

### 1.3 Required indexes and constraints

- Unique active membership: `{ conversationId: 1, userId: 1 }` with history handled by status fields or a separate history strategy.
- Group listing by member: `{ userId: 1, status: 1, updatedAt: -1 }`.
- Role authorization: `{ conversationId: 1, status: 1, role: 1 }`.
- Message pagination: `{ conversationId: 1, createdAt: -1, _id: -1 }`.
- Invitation lookup: unique `{ tokenHash: 1 }`.
- Invitation administration: `{ conversationId: 1, revokedAt: 1, expiresAt: 1 }`.
- Join requests: unique pending `{ conversationId: 1, userId: 1, status: 1 }` and admin queue `{ conversationId: 1, status: 1, requestedAt: 1 }`.
- Notification dedupe key: `{ userId: 1, messageId: 1, kind: 1 }` if notification delivery records exist.
- Use MongoDB transactions where supported for group creation, owner transfer, membership changes, invitation use increments, approval, and deletion/closure.

## 2. Authorization policy

Centralize authorization in backend services, not route handlers or the client.

### 2.1 Role hierarchy

- Owner: full group control, ownership transfer, closure/deletion.
- Admin: member management, settings, invitations, join approvals, subject to owner-only operations.
- Member: messaging and member additions only when group settings permit.

### 2.2 Server-side guards

Create reusable guards/services such as:

- `requireAuthenticatedUser`.
- `loadActiveGroupMember`.
- `requireGroupMember`.
- `requireGroupAdmin`.
- `requireGroupOwner`.
- `assertGroupSettingAllows(action, member)`.
- `assertNotBannedOrRemoved`.
- `assertConversationActive`.

Every HTTP request and Socket.IO event must resolve membership from the database or a carefully invalidated authorization cache. Never trust `role`, `isAdmin`, `memberIds`, or permission values from the client.

### 2.3 Ownership rules

- A group must always have exactly one active owner unless the product explicitly supports a closed/no-owner state.
- The owner cannot leave without transferring ownership to an active admin or completing a controlled succession flow.
- If the owner is removed or deleted, execute ownership transfer atomically.
- Demoting/removing the last administrator is rejected unless another administrator is promoted in the same transaction.
- Owner-only actions: transfer ownership, close/delete group, revoke all links, and final destructive lifecycle actions.

## 3. API contract

Use the backend's existing versioning, response envelope, validation library, error codes, and route naming. The following is the proposed contract, not a claim about current routes.

### 3.1 Groups and membership

| Method | Route | Authorization | Purpose |
|---|---|---|---|
| POST | `/api/groups` | Authenticated | Create group, owner membership, initial members, optional picture |
| GET | `/api/groups` | Authenticated | List groups visible to current user with last message/unread summary |
| GET | `/api/groups/:groupId` | Active member | Group metadata and caller-scoped permissions |
| PATCH | `/api/groups/:groupId` | Setting permission | Update name, description, picture; create system events |
| DELETE | `/api/groups/:groupId` | Owner | Close/delete group according to retention policy |
| POST | `/api/groups/:groupId/members` | Add-member permission | Add one or more existing users |
| DELETE | `/api/groups/:groupId/members/:userId` | Admin | Remove member; reject owner removal outside transfer flow |
| POST | `/api/groups/:groupId/leave` | Active member | Leave, with owner-transfer validation |
| POST | `/api/groups/:groupId/admins` | Owner/admin policy | Promote active member |
| DELETE | `/api/groups/:groupId/admins/:userId` | Owner | Demote admin |
| POST | `/api/groups/:groupId/transfer-ownership` | Owner | Transfer owner role atomically |
| PATCH | `/api/groups/:groupId/settings` | Admin | Update privacy/permission/invitation settings |
| PATCH | `/api/groups/:groupId/members/:userId/notifications` | Self | Update caller's mute/archive/notification state |

### 3.2 Messages and media

| Method | Route | Authorization | Purpose |
|---|---|---|---|
| GET | `/api/groups/:groupId/messages` | Active member | Cursor-paginated messages |
| POST | `/api/groups/:groupId/messages` | Active member + send guard | HTTP fallback/send path with idempotency key |
| POST | `/api/groups/:groupId/messages/:messageId/reactions` | Active member | Add/update reaction |
| DELETE | `/api/groups/:groupId/messages/:messageId` | Sender/admin policy | Delete for self/everyone according to policy |
| POST | `/api/groups/:groupId/messages/:messageId/read` | Active member | Update read cursor where enabled |
| GET | `/api/groups/:groupId/media` | Active member | Group-scoped media/documents |
| POST | `/api/groups/:groupId/media` | Active member + send guard | Reuse existing upload pipeline and validate type/size |

### 3.3 Invitations and join requests

| Method | Route | Authorization | Purpose |
|---|---|---|---|
| POST | `/api/groups/:groupId/invitations` | Admin + invitations enabled | Create link with expiration/max uses |
| GET | `/api/groups/:groupId/invitations` | Admin | List caller-safe invitation metadata |
| DELETE | `/api/groups/:groupId/invitations/:invitationId` | Admin | Revoke link |
| POST | `/api/groups/join/:token` | Authenticated | Join directly or create approval request |
| POST | `/api/groups/:groupId/join-requests` | Authenticated | Explicit join request if supported |
| GET | `/api/groups/:groupId/join-requests` | Admin | Pending request queue |
| POST | `/api/groups/:groupId/join-requests/:requestId/approve` | Admin | Approve and create membership |
| POST | `/api/groups/:groupId/join-requests/:requestId/reject` | Admin | Reject with optional reason |

Invitation behavior:

1. Generate cryptographically random raw token.
2. Store a strong hash only.
3. Return the raw token once in a shareable URL.
4. Validate expiration, revocation, usage count, group status, current membership, removed/banned status, and invitation setting.
5. Atomically increment usage and create membership/request.
6. Reject replay, over-limit, expired, revoked, removed, banned, or closed-group joins.
7. Rate-limit generation and join attempts by user, IP/device, group, and token hash.

### 3.4 Response and error conventions

Match the existing backend envelope. At minimum define stable machine-readable codes:

- `AUTH_REQUIRED`
- `GROUP_NOT_FOUND`
- `GROUP_ACCESS_DENIED`
- `GROUP_NOT_ACTIVE`
- `GROUP_ROLE_REQUIRED`
- `GROUP_PERMISSION_DENIED`
- `OWNER_TRANSFER_REQUIRED`
- `LAST_ADMIN_REQUIRED`
- `INVITATION_INVALID`
- `INVITATION_EXPIRED`
- `INVITATION_REVOKED`
- `INVITATION_LIMIT_REACHED`
- `JOIN_REQUEST_PENDING`
- `ALREADY_GROUP_MEMBER`
- `MESSAGE_SEND_FORBIDDEN`
- `MESSAGE_NOT_FOUND`
- `IDEMPOTENCY_CONFLICT`

## 4. Socket.IO design

Use the existing Socket.IO server, namespace, auth middleware, and event naming if available.

### 4.1 Connection authentication

- Authenticate the socket using the existing JWT handshake mechanism.
- Resolve the user server-side.
- Support multiple sockets per user/device.
- Track socket-to-user and socket-to-group membership server-side.
- Never accept a client-provided role or membership list.

### 4.2 Room authorization

Recommended room: `group:${groupId}`.

`group:join` flow:

1. Verify authenticated user.
2. Load active membership.
3. Verify group is active.
4. Join room only after authorization.
5. Register the socket in an authorization map.
6. On removal, leave, ban, group close, or role/permission change, evict all active sockets for the affected user/group.

### 4.3 Events

| Direction | Event | Required behavior |
|---|---|---|
| Client → server | `group:join` | Authenticated membership check; acknowledgement with scoped group state |
| Client → server | `group:leave` | Validate membership; remove all user sockets from room |
| Client → server | `group:typing:start/stop` | Verify active membership; broadcast without exposing unauthorized users |
| Client → server | `group:message:send` | Validate membership, send permission, payload, attachment references, and idempotency key |
| Server → clients | `group:message:new` | Broadcast persisted message to currently authorized room members |
| Client → server | `group:message:read` | Verify membership and read-receipt setting; update read cursor |
| Client → server | `group:message:reaction` | Verify membership and message scope; persist then broadcast |
| Client → server | `group:message:delete` | Apply sender/admin policy; persist then broadcast |
| Server → clients | `group:system-event` | Broadcast join/leave/role/settings/member lifecycle events |
| Server → clients | `group:member:access-revoked` | Notify/evict affected sockets immediately |
| Server → clients | `group:permissions:changed` | Refresh effective permissions and disable disallowed actions |
| Server → clients | `group:unread:updated` | Update list badge/read state without duplicating private-chat logic |

Every send event must include a client-generated `idempotencyKey`. The server must persist or cache the key per sender/conversation and return the original message for retries. Acknowledgements must distinguish success, validation failure, authorization failure, and transient failure.

### 4.4 Reconnection

On reconnect:

1. Reauthenticate.
2. Re-fetch current group membership/permissions.
3. Rejoin only authorized rooms.
4. Fetch messages after the last acknowledged cursor or use the existing sync mechanism.
5. Reconcile optimistic messages by idempotency key.

## 5. Mobile screens and navigation

Use the existing Expo Router route groups, layout, design tokens, error/loading patterns, and reusable chat/contact components.

### Screens

1. **Create Group** — name, description, picture picker, continue/create action.
2. **Select Group Members** — searchable existing users, multi-select, selected count, optional empty selection.
3. **Group Chat** — reuse private chat list/composer; show sender name/avatar, system events, replies, reactions, attachments, unread marker, typing, read state, and permission-aware composer.
4. **Group Information** — picture, title, description, member count, media/docs, invitation, privacy, notifications, exit/delete controls.
5. **Group Members** — active members, roles, join dates, admin actions scoped by permissions.
6. **Administrator Management** — promote/demote, owner transfer, last-admin safeguards.
7. **Privacy and Permissions** — edit info, send messages, add members, approve members, invitation control, read receipts, forwarding policy, disappearing duration.
8. **Group Invitation** — generate/revoke links, expiration/max uses, copy/share using Android sharing options.
9. **Pending Join Requests** — approve/reject, request metadata, admin-only access.
10. **Group Media and Documents** — reuse existing media/document viewers and group-scoped pagination.

### Conversation-list integration

- Add group conversations to the same list abstraction used by private conversations.
- Use `conversation.type` to select avatar/title/member-count presentation.
- Preserve existing private-chat sorting, unread logic, mute/archive behavior, and navigation.
- Group-specific notification/mute state must be per membership, not stored globally on the group.

### Client data rules

- Fetch with the existing Fetch wrapper and AsyncStorage JWT.
- Keep optimistic messages keyed by idempotency key and reconcile with server IDs.
- Treat all client role/permission values as display hints only; refresh server state after mutations.
- Hide unavailable actions for usability, but rely on backend authorization for security.
- Display a clear non-E2EE privacy explanation unless actual E2EE exists and has been verified.

## 6. Group system messages

Persist system messages through the same ordered message stream where possible:

- Member joined.
- Member left.
- Member removed.
- Administrator promoted/demoted.
- Ownership transferred.
- Group name changed.
- Group picture changed.
- Group description changed.
- Group permissions changed.
- Invitation settings changed.
- Group closed/deleted.

System messages must be generated server-side after the successful state transition, include actor/subject metadata, and never rely on client-authored event text.

## 7. Notifications and unread state

Extend, do not replace, the existing Expo push implementation.

### Eligibility

For each new group message:

- Exclude sender.
- Require active membership at delivery time.
- Exclude users actively viewing the same group conversation when presence/view state is trustworthy.
- Respect group-specific mute/archive/notification mode and global notification preferences.
- Support mention-only mode if existing message parsing supports it.
- Include group name and sender display name.
- Deduplicate by `(userId, messageId, notificationKind)`.
- Do not notify removed/left/banned users.

### Join-request notifications

- Notify active admins when a new request is created.
- Deduplicate repeated request notifications.
- Remove or resolve notifications when a request is approved/rejected.

### Read/unread

- Store a per-membership last-read message/cursor.
- Compute unread count from the membership cursor, not by trusting the client-provided count.
- Respect disabled read receipts by omitting other-member read state while preserving the caller's local unread behavior.

## 8. Upload and media policy

Reuse the existing Multer/Cloudinary path after inspection.

- Validate MIME type, extension, byte size, duration, and image/video dimensions server-side.
- Bind uploaded assets to the authorized group message/conversation.
- Do not allow arbitrary Cloudinary public IDs from clients.
- Use signed/private delivery if supported by the existing media policy.
- Prevent removed users from retrieving new group media.
- Define whether deletion removes the message reference only or also the shared asset; never delete assets still referenced elsewhere.
- Voice messages are included only if the current client/backend audio pipeline supports recording, upload, playback, and validation.

## 9. Lifecycle policy

### Leave

- Member leave removes active access, evicts sockets, updates membership status, writes system message, and stops future notifications.
- Owner leave requires transfer to an active admin in the same transaction.
- Admin leave is rejected if it would leave no administrator unless another admin is selected atomically.

### Remove/ban

- Only authorized admins can remove members.
- Removed/banned users lose HTTP, Socket.IO, media, message, and notification access immediately.
- Existing invitation tokens cannot bypass a removal/ban.
- Store actor and reason for auditability.

### Close/delete

- Owner-only operation.
- Mark the group closed before revoking links and evicting sockets.
- Reject new messages, joins, and membership mutations after closure.
- Notify affected users according to product policy.
- Preserve or purge messages/media according to the existing retention policy; never cascade into unrelated private conversations.
- Record an audit event.

### Archive/mute

- Per-user membership preferences only.
- Must not alter group state or other users' notifications.

## 10. Security and abuse controls

- Authenticate every protected HTTP route and socket connection.
- Authorize every group read, mutation, message, media access, and room join.
- Use schema validation, payload size limits, safe string normalization, and output escaping.
- Hash invitations; use cryptographically secure tokens; expire/revoke and rate-limit them.
- Use unique constraints and transactions for duplicate membership, invitation use, approval, role changes, and ownership transfer.
- Prevent group enumeration: list only groups the caller belongs to; return non-distinguishing errors where appropriate.
- Avoid leaking member lists, message content, invitation existence, or group metadata to non-members.
- Rate-limit group creation, invite generation, join attempts, member additions, message sends, and media uploads using existing infrastructure.
- Audit owner/admin actions and sensitive settings changes.
- Handle deleted/deactivated users without breaking message history or authorization.
- Never hardcode administrator IDs.
- Never claim end-to-end encryption without an implemented and tested E2EE protocol.

## 11. Testing plan

### Backend unit tests

- Role hierarchy and every permission setting.
- Owner transfer and last-admin protection.
- Duplicate membership prevention.
- Removed/banned user access denial.
- Invitation hashing, expiration, revocation, max uses, replay, and rate limits.
- Join approval transitions and duplicate requests.
- Message send restriction, idempotency, deletion, reactions, and system-event generation.
- Notification eligibility, mute, active-view suppression, and deduplication.
- Media validation and reference-safe deletion.

### Backend integration tests

- Group creation creates conversation + owner membership atomically.
- Initial member creation is atomic and rolls back on failure.
- Group detail/messages are inaccessible to non-members.
- Every proposed HTTP endpoint returns correct auth/validation/error codes.
- Owner/admin/member mutation matrix.
- Group closure revokes links, blocks writes, and preserves unrelated data.

### Socket.IO tests

- Unauthorized room join fails.
- Authorized members receive messages; non-members do not.
- Multiple sockets/devices receive one logical message.
- Duplicate idempotency keys do not duplicate messages.
- Reconnect restores authorized rooms only.
- Removal/leave/ban evicts every active socket immediately.
- Permission changes affect the next send immediately.
- Acknowledgements distinguish success and failure.

### Mobile tests

- Navigation and guarded screens.
- Create group with and without initial members.
- Member selection and search.
- Message rendering, replies, reactions, deletion, attachments, system events, typing, unread, and read state.
- Invitation copy/share/join flows.
- Approval, admin controls, owner transfer, leave/delete flows.
- Offline/reconnect and optimistic-message reconciliation.
- Notification deep links and mute behavior.
- Regression coverage for private conversations, auth, contacts, profile, and file sharing.

### Manual acceptance matrix

Use at least owner, admin, member, removed user, and non-member accounts across multiple devices:

1. Create group and verify owner/admin membership.
2. Add multiple members and verify list/conversation visibility.
3. Send text/media/document messages.
4. Verify sender names, avatars, system events, replies, reactions, deletes, receipts, unread, and typing.
5. Promote/demote admins.
6. Toggle administrator-only messaging/editing/member adds.
7. Generate, expire, revoke, limit, and reuse invitation links.
8. Enable approval and approve/reject requests.
9. Remove a member and verify HTTP/socket/media/notification denial.
10. Leave as member/admin/owner and verify transfer safeguards.
11. Close/delete group and verify safe retention and access revocation.
12. Confirm private chats remain unaffected.

## 12. Delivery phases and approval gates

### Phase 1 — Architecture confirmation

- Inspect the actual mobile and backend repositories.
- Produce the real file-by-file change map.
- Confirm model reuse, socket events, notification flow, upload path, navigation, and test framework.
- No feature code until this report is approved.

### Phase 2 — Persistence, creation, and membership

- Implement models/schema extensions, indexes, validation, group creation/list/detail, add/remove/leave, role basics, and initial mobile flows.
- Run migrations/index creation and backend tests.
- Report every file changed and wait for approval.

### Phase 3 — Invitations, approvals, privacy, permissions

- Implement invitation records and hashing, join requests, settings, admin controls, and related screens.
- Test expiration, revocation, max uses, approval, and unauthorized actions.
- Wait for approval.

### Phase 4 — Real-time messaging

- Integrate group rooms, authenticated joins, message events, acknowledgements, dedupe, reconnect, typing, reads, and immediate revocation.
- Test multiple sockets/devices and private-chat regression.
- Wait for approval.

### Phase 5 — Mobile screens and navigation

- Complete all group screens and conversation-list integration using existing components.
- Test loading/error/offline/deep-link behavior.
- Wait for approval.

### Phase 6 — Notifications and unread state

- Extend Expo push logic, group mute/preferences, active-view suppression, admin request notifications, and unread/read cursors.
- Test deduplication and membership changes.
- Wait for approval.

### Phase 7 — Lifecycle and deletion

- Complete ownership transfer, leave, removal/ban, closure/deletion, media retention, archive, and mute.
- Test all lifecycle transitions and socket eviction.
- Wait for approval.

### Phase 8 — Full verification

- Run unit/integration/socket/mobile tests, lint, builds, migrations, and manual multi-account acceptance.
- Verify private messaging and unrelated features remain intact.
- Publish final changed-file list, test results, limitations, and deployment/rollback notes.

## 13. Phase completion report format

After every phase, report:

1. Implemented behavior.
2. Files created and modified.
3. Database/index/migration changes.
4. API and socket event changes.
5. Security and authorization behavior.
6. Tests run and results.
7. Known limitations or unresolved errors.
8. Explicit request for approval before the next phase.

## 14. Current repository impact

For the current `admin-web` repository:

- No application source files should be modified for this end-user feature.
- The admin dashboard may later receive optional group moderation pages only if separately requested and backed by agreed admin APIs.
- The complete group-chat implementation belongs in the missing LinkApp mobile/backend repositories.
