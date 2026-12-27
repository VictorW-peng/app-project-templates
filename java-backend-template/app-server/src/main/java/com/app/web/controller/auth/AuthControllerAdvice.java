package com.app.web.controller.auth;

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

import com.app.core.web.exception.AuthErrorResponse;
import com.app.common.exception.user.*;
import com.app.common.exception.ServiceException;
import com.app.common.error.CommonErrorCode;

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

    @ExceptionHandler({HttpMessageNotReadableException.class, org.springframework.web.HttpMediaTypeNotSupportedException.class})
    public ResponseEntity<Map<String, Object>> unreadableBody(Exception e)
    {
        return ResponseEntity.badRequest().body(AuthErrorResponse.body("invalid_request", "请求正文不是合法的 JSON。", null));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> failure(Exception e)
    {
        if (e instanceof BlackListException || e instanceof UserPasswordRetryLimitExceedException)
            return error(403, "account_locked", "登录已被拒绝，请稍后重试。");
        if (e instanceof UserPasswordNotMatchException || e instanceof UserNotExistsException)
            return error(401, "invalid_credentials", "用户名或密码不正确。");
        if (e instanceof ServiceException service)
        {
            if (service.getErrorCode() == CommonErrorCode.UNAUTHORIZED)
                return error(401, "unauthenticated", "登录已失效。");
            if (service.getErrorCode() == CommonErrorCode.FORBIDDEN)
                return error(403, "permission_denied", "请求来源无效。");
        }
        return error(500, "internal_error", "服务暂不可用，请稍后重试。");
    }

    private ResponseEntity<Map<String, Object>> error(int status, String code, String message)
    {
        return ResponseEntity.status(status).body(AuthErrorResponse.body(code, message, null));
    }
}
