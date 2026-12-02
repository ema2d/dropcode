package com.dropcode.backend.stats;

import java.util.List;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.dropcode.backend.security.AdminAuth;
import com.dropcode.backend.security.ClientIpResolver;
import com.dropcode.backend.stats.Stats.DayStats;

import jakarta.servlet.http.HttpServletRequest;

/** Numbers for the local admin dashboard. */
@RestController
class AdminStatsController {

    static final int MAX_DAYS = 90;

    private final Stats stats;
    private final StringRedisTemplate redis;
    private final AdminAuth admin;
    private final ClientIpResolver ips;

    AdminStatsController(Stats stats, StringRedisTemplate redis, AdminAuth admin, ClientIpResolver ips) {
        this.stats = stats;
        this.redis = redis;
        this.admin = admin;
        this.ips = ips;
    }

    @GetMapping("/api/v1/admin/stats")
    StatsResponse stats(@RequestParam(defaultValue = "30") int days,
            @RequestHeader(name = AdminAuth.HEADER, required = false) String token, HttpServletRequest http) {
        admin.require(token, ips.resolve(http));
        Long openReports = redis.opsForStream().size("reports");
        return new StatsResponse(stats.lastDays(Math.clamp(days, 1, MAX_DAYS)), stats.activeShares(),
                openReports == null ? 0 : openReports);
    }

    record StatsResponse(List<DayStats> days, long activeShares, long openReports) {
    }
}
