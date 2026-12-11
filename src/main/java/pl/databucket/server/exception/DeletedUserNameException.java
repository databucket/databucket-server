package pl.databucket.server.exception;

/**
 * A new user was given the name of a deleted user: the name stays reserved, but the deleted user can be restored
 * with the values of the request ({@code POST /api/manage/users?restore=true}).
 */
public class DeletedUserNameException extends ItemAlreadyExistsException {

    public DeletedUserNameException(String username) {
        super("The name '" + username + "' belongs to a deleted user and stays reserved, so the history and the audit"
                + " keep pointing to that user. Restore that user or choose another name.");
    }
}
