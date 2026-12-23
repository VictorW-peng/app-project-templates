package com.platform.web.controller.auth;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.platform.core.web.exception.AuthErrorResponse;

/**
 * 认证端点的参数校验错误按认证契约返回 400 invalid_request，优先于全局 AjaxResult 处理器。
 */
@RestControllerAdvice(assignableTypes = AuthController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class AuthControllerAdvice
{
    @ExceptionHandler(BindException.class)
    public ResponseEntity<Map<String, Object>> invalidRequest(BindException e)
    {
        List<Map<String, String>> details = new ArrayList<>();
        e.getBindingResult().getFieldErrors().forEach(error -> {
            Map<String, String> detail = new LinkedHashMap<>();
            detail.put("field", error.getField());
            detail.put("message", error.getDefaultMessage());
            details.add(detail);
        });
        return ResponseEntity.badRequest().body(AuthErrorResponse.body("invalid_request", "参数校验失败。", details));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, Object>> unreadableBody(HttpMessageNotReadableException e)
    {
        return ResponseEntity.badRequest().body(AuthErrorResponse.body("invalid_request", "请求正文不是合法的 JSON。", null));
    }
}
