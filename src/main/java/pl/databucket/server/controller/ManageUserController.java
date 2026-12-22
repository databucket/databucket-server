package pl.databucket.server.controller;

import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.databucket.server.dto.ManageUserDtoRequest;
import pl.databucket.server.dto.ManageUserDtoResponse;
import pl.databucket.server.dto.ResetPasswordDtoRequest;
import pl.databucket.server.exception.DeletedUserNameException;
import pl.databucket.server.exception.ExceptionFormatter;
import pl.databucket.server.exception.ItemAlreadyExistsException;
import pl.databucket.server.exception.ItemAlreadyUsedException;
import pl.databucket.server.exception.SomeItemsNotFoundException;
import pl.databucket.server.service.ManageUserService;

import jakarta.validation.Valid;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Hidden
@PreAuthorize("hasRole('SUPER')")
@CrossOrigin(origins = "*", maxAge = 3600)
@RequestMapping("/api/manage/users")
@RestController
public class ManageUserController {

    @Autowired
    private ManageUserService manageUserService;

    private final ExceptionFormatter exceptionFormatter = new ExceptionFormatter(ManageUserController.class);

    /**
     * Creates a user. The name of a deleted user is refused with {@code deletedUser: true} in the answer; with
     * {@code restore=true} that user is brought back with the values of the request instead.
     */
    @PostMapping
    public ResponseEntity<?> createUser(@Valid @RequestBody ManageUserDtoRequest manageUserDtoRequest,
                                        @RequestParam(required = false, defaultValue = "false") boolean restore) {
        try {
            ManageUserDtoResponse manageUserDtoResponse = manageUserService.createUser(manageUserDtoRequest, restore);
            return new ResponseEntity<>(manageUserDtoResponse, HttpStatus.CREATED);
        } catch (DeletedUserNameException e) {
            ResponseEntity<Map<String, Object>> response = exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
            Map<String, Object> body = new HashMap<>(response.getBody());
            body.put("deletedUser", true);
            return new ResponseEntity<>(body, response.getStatusCode());
        } catch (ItemAlreadyExistsException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (IllegalArgumentException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (SomeItemsNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    /** All users not deleted; with search: up to limit users whose name or email contains it (the search, Ctrl+K). */
    @GetMapping
    public ResponseEntity<?> getUsers(@RequestParam(required = false) String search,
                                      @RequestParam(required = false, defaultValue = "8") int limit) {
        if (search != null)
            return new ResponseEntity<>(manageUserService.searchUsers(search, limit), HttpStatus.OK);
        try {
            List<ManageUserDtoResponse> usersDto = manageUserService.getUsers();
            return new ResponseEntity<>(usersDto, HttpStatus.OK);
        } catch (IllegalArgumentException e1) {
            return exceptionFormatter.customException(e1, HttpStatus.NOT_ACCEPTABLE);
        }
    }

    @PutMapping
    public ResponseEntity<?> modifyUser(@Valid @RequestBody ManageUserDtoRequest userDtoRequest) {
        try {
            ManageUserDtoResponse manageUserDtoResponse = manageUserService.modifyUser(userDtoRequest);
            return new ResponseEntity<>(manageUserDtoResponse, HttpStatus.OK);
        } catch (ItemAlreadyExistsException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (IllegalArgumentException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // soft delete, see ManageUserService.deleteUser
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteUser(@PathVariable long id) {
        try {
            manageUserService.deleteUser(id);
            return new ResponseEntity<>(HttpStatus.NO_CONTENT);
        } catch (ItemAlreadyUsedException e) {
            return exceptionFormatter.customException(e, HttpStatus.CONFLICT);
        } catch (IllegalArgumentException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    @PostMapping(value = "/password/reset")
    public ResponseEntity<?> resetPassword(@Valid @RequestBody ResetPasswordDtoRequest resetPasswordDtoRequest) {
        try {
            manageUserService.resetPassword(resetPasswordDtoRequest);
            return new ResponseEntity<>(HttpStatus.OK);
        } catch (IllegalArgumentException e1) {
            return exceptionFormatter.customException(e1, HttpStatus.NOT_ACCEPTABLE);
        }
    }
}
