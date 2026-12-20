package pl.databucket.server.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.databucket.server.dto.ApiTokenCreateDto;
import pl.databucket.server.exception.ExceptionFormatter;
import pl.databucket.server.exception.ItemAlreadyExistsException;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.service.ApiTokenService;

import java.util.Map;

/**
 * API tokens of the users of the project (Settings > Users > API tokens), ADMIN: for AI agents (MCP) and robots, sent
 * as "Authorization: Bearer dbk_...", like a sign-in token but valid until it expires or is revoked.
 */
@Tag(name = "API tokens", description = "Long-lived tokens of the users of the project for AI agents (MCP) and robots (ADMIN)")
@RestController
@RequestMapping("/api/users")
public class ApiTokenController {

    private final ApiTokenService tokenService;
    private final ExceptionFormatter exceptionFormatter = new ExceptionFormatter(ApiTokenController.class);

    public ApiTokenController(ApiTokenService tokenService) {
        this.tokenService = tokenService;
    }

    @Operation(summary = "The longest validity of a new token, in days (databucket.api-tokens.max-days)")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping(value = "/api-tokens/config", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> getConfig() {
        return ResponseEntity.ok(Map.of("maxDays", tokenService.getMaxDays()));
    }

    @Operation(summary = "The API tokens of a user of the project, the newest first (without the tokens themselves)")
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping(value = "/{userId}/api-tokens", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> getTokens(@PathVariable long userId) {
        try {
            return ResponseEntity.ok(tokenService.getTokens(userId));
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        }
    }

    @Operation(summary = "Creates an API token of a user of the project; the answer holds the token, shown only this once")
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping(value = "/{userId}/api-tokens", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> createToken(@PathVariable long userId, @RequestBody ApiTokenCreateDto request) {
        try {
            return new ResponseEntity<>(tokenService.createToken(userId, request), HttpStatus.CREATED);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (ItemAlreadyExistsException | IllegalArgumentException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (ApiTokenService.ApiTokenNotAllowedException e) {
            return exceptionFormatter.customException(e, HttpStatus.FORBIDDEN);
        }
    }

    @Operation(summary = "Revokes (deletes) an API token: it stops working at once")
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping(value = "/{userId}/api-tokens/{tokenId}")
    public ResponseEntity<?> revokeToken(@PathVariable long userId, @PathVariable long tokenId) {
        try {
            tokenService.revokeToken(userId, tokenId);
            return new ResponseEntity<>(HttpStatus.OK);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        }
    }
}
