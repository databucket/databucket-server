package pl.databucket.server.dto;

/** A user found by the search of Management (Ctrl+K). */
public record UserMatchDto(long id, String username, String email, String description) {
}
