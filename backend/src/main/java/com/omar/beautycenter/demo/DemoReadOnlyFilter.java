package com.omar.beautycenter.demo;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Profile("demo")
@Order(-110)
public class DemoReadOnlyFilter extends OncePerRequestFilter {
    private long window;
    private final Map<String, Integer> requests = new HashMap<>();

    private synchronized boolean allow(String ip) {
        long minute = System.currentTimeMillis() / 60000;
        if (minute != window) {
            requests.clear();
            window = minute;
        }
        if (requests.size() >= 8192 && !requests.containsKey(ip)) return false;
        return requests.merge(ip, 1, Integer::sum) <= 360;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("X-Beauty-Demo", "read-only");
        if (!Set.of("GET", "HEAD", "OPTIONS").contains(request.getMethod())) {
            response.setStatus(403);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"code\":\"DEMO_READ_ONLY\",\"message\":\"النسخة التجريبية للعرض فقط\"}");
            return;
        }
        if (!allow(request.getRemoteAddr())) {
            response.setStatus(429);
            response.setHeader("Retry-After", "60");
            return;
        }
        chain.doFilter(request, response);
    }
}
