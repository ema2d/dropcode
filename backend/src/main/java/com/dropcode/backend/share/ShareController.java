package com.dropcode.backend.share;

import java.util.function.Supplier;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.dropcode.backend.security.AbuseGuard;
import com.dropcode.backend.security.ClientIpResolver;
import com.dropcode.backend.security.HumanCheck;
import com.dropcode.backend.share.ShareDtos.CompleteShareResponse;
import com.dropcode.backend.share.ShareDtos.CreateShareRequest;
import com.dropcode.backend.share.ShareDtos.CreateShareResponse;
import com.dropcode.backend.share.ShareDtos.DownloadRequest;
import com.dropcode.backend.share.ShareDtos.DownloadResponse;
import com.dropcode.backend.share.ShareDtos.OwnerStatusResponse;
import com.dropcode.backend.share.ShareDtos.ShareInfoResponse;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/shares")
class ShareController {

    static final String TURNSTILE_HEADER = "X-Turnstile-Token";
    static final String OWNER_HEADER = "X-Owner-Token";

    private final ShareService service;
    private final AbuseGuard guard;
    private final ClientIpResolver ips;

    ShareController(ShareService service, AbuseGuard guard, ClientIpResolver ips) {
        this.service = service;
        this.guard = guard;
        this.ips = ips;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    CreateShareResponse create(@Valid @RequestBody CreateShareRequest request, HttpServletRequest http) {
        String ip = ips.resolve(http);
        // Large-file limit first: a refused large upload must not use up the normal quota
        if (request.size() > ShareDtos.LARGE_FILE_SIZE) {
            guard.checkLargeCreate(ip);
        }
        guard.checkCreate(ip);
        return service.create(request);
    }

    @PostMapping("/{code}/complete")
    CompleteShareResponse complete(@PathVariable String code,
            @RequestHeader(name = TURNSTILE_HEADER, required = false) String turnstile, HttpServletRequest http) {
        String ip = ips.resolve(http);
        guardLookup(ip, guard.humanCheck(ip, turnstile));
        return recordingFailures(ip, () -> service.complete(code));
    }

    @GetMapping("/{code}")
    ShareInfoResponse info(@PathVariable String code,
            @RequestHeader(name = TURNSTILE_HEADER, required = false) String turnstile, HttpServletRequest http) {
        String ip = ips.resolve(http);
        guardLookup(ip, guard.humanCheck(ip, turnstile));
        return recordingFailures(ip, () -> service.info(code));
    }

    @PostMapping("/{code}/download")
    DownloadResponse download(@PathVariable String code,
            @Valid @RequestBody(required = false) DownloadRequest request,
            @RequestHeader(name = TURNSTILE_HEADER, required = false) String turnstile, HttpServletRequest http) {
        String ip = ips.resolve(http);
        HumanCheck human = guard.humanCheck(ip, turnstile);
        guardLookup(ip, human);
        guard.checkPasswordAttempts(ip);
        return recordingFailures(ip, () -> service.download(code, request, human));
    }

    /** The uploader's own view of a share ("My files"). Wrong token or gone = the usual 404. */
    @GetMapping("/{code}/owner")
    OwnerStatusResponse ownerStatus(@PathVariable String code,
            @RequestHeader(name = OWNER_HEADER, required = false) String ownerToken, HttpServletRequest http) {
        guard.checkOwner(ips.resolve(http));
        return service.ownerStatus(code, ownerToken);
    }

    /** The uploader deletes the share before it expires. */
    @DeleteMapping("/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteNow(@PathVariable String code,
            @RequestHeader(name = OWNER_HEADER, required = false) String ownerToken, HttpServletRequest http) {
        guard.checkOwner(ips.resolve(http));
        service.deleteNow(code, ownerToken);
    }

    private void guardLookup(String ip, HumanCheck human) {
        guard.checkLookup(ip);
        guard.checkCaptcha(ip, human);
    }

    /** Unknown codes count towards the captcha, wrong passwords towards the password limit. */
    private <T> T recordingFailures(String ip, Supplier<T> call) {
        try {
            return call.get();
        } catch (ErrorResponseException e) {
            if (e.getStatusCode() == HttpStatus.NOT_FOUND) {
                guard.recordBadCode(ip);
            } else if (e.getStatusCode() == HttpStatus.UNAUTHORIZED) {
                guard.recordWrongPassword(ip);
            }
            throw e;
        }
    }
}
