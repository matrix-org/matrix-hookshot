// Example match: @alice:example.org.
const MATRIX_USER_ID_REGEX = /^@[^\s:]+:[^\s]+$/u;
// Example match: !room:example.org.
const MATRIX_ROOM_ID_REGEX = /^![^\s:]+:[^\s]+$/u;
// Room version 12 room IDs are the unpadded base64url hash of the create event.
const MATRIX_DOMAINLESS_ROOM_ID_REGEX = /^![A-Za-z0-9_-]{43}$/u;
// Example match: a value containing a space or newline.
const CONTROL_OR_WHITESPACE_REGEX = /[\p{Cc}\p{White_Space}]/u;

/**
 * Checks whether a value has Matrix user ID form (not the full grammar).
 * @see https://spec.matrix.org/v1.16/appendices/#user-identifiers
 * @example `isMatrixUserId("@alice:example.org")`
 */
export function isMatrixUserId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    MATRIX_USER_ID_REGEX.test(value) &&
    value.length <= 255 &&
    !CONTROL_OR_WHITESPACE_REGEX.test(value)
  );
}

/**
 * Checks whether a value is a device ID usable as a to-device recipient.
 * The wildcard `*` is excluded because it targets all devices.
 * @example `isMatrixDeviceId("DEVICE123")`
 */
export function isMatrixDeviceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value !== "*" &&
    value.length <= 255 &&
    !CONTROL_OR_WHITESPACE_REGEX.test(value)
  );
}

/**
 * Checks whether a value has Matrix room ID form (not the full grammar).
 * @see https://spec.matrix.org/v1.16/appendices/#room-ids
 * @see https://spec.matrix.org/v1.16/rooms/v12/#client-considerations
 * @example `isMatrixRoomId("!room:example.org")`
 * @example `isMatrixRoomId("!AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")`
 */
export function isMatrixRoomId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (MATRIX_ROOM_ID_REGEX.test(value) ||
      MATRIX_DOMAINLESS_ROOM_ID_REGEX.test(value)) &&
    value.length <= 255 &&
    !CONTROL_OR_WHITESPACE_REGEX.test(value)
  );
}

/**
 * Checks whether a value has Matrix event ID form (not the full grammar).
 * @see https://spec.matrix.org/v1.16/appendices/#event-ids
 * @example `isMatrixEventId("$event123")`
 */
export function isMatrixEventId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("$") &&
    value.length > 1 &&
    value.length <= 255 &&
    !CONTROL_OR_WHITESPACE_REGEX.test(value)
  );
}
