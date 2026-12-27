package com.app.core.web.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.BindException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import com.app.common.core.domain.AjaxResult;
import com.app.common.error.ErrorCode;
import com.app.common.exception.ServiceException;
import static com.app.common.error.CommonErrorCode.*;

/** 不把原始参数、数据库异常正文及内部栈写入日志或响应。 */
@RestControllerAdvice
public class GlobalExceptionHandler
{
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<AjaxResult> forbidden() { return error(FORBIDDEN); }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<AjaxResult> method() { return error(METHOD_NOT_ALLOWED); }

    @ExceptionHandler(DuplicateKeyException.class)
    public ResponseEntity<AjaxResult> conflict() { return error(CONFLICT); }

    @ExceptionHandler(ServiceException.class)
    public ResponseEntity<AjaxResult> service(ServiceException e)
    {
        return error(e.getErrorCode() == null ? SYSTEM_ERROR : e.getErrorCode());
    }

    @ExceptionHandler({BindException.class, HttpMessageNotReadableException.class, HandlerMethodValidationException.class,
            ServletRequestBindingException.class, MethodArgumentTypeMismatchException.class, HttpMediaTypeNotSupportedException.class})
    public ResponseEntity<AjaxResult> invalid() { return error(INVALID_ARGUMENT); }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<AjaxResult> failure(Exception failure)
    {
        log.error("Request failed ({})", failure.getClass().getSimpleName());
        return error(SYSTEM_ERROR);
    }

    private ResponseEntity<AjaxResult> error(ErrorCode code)
    {
        return ResponseEntity.status(code.getStatusCode()).body(AjaxResult.error(code));
    }
}
