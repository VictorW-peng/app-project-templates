package com.platform.core.aspectj;

import java.lang.reflect.Method;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Pointcut;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.aop.support.AopUtils;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import com.platform.common.annotation.DataSource;
import com.platform.common.enums.DataSourceType;
import com.platform.core.datasource.DynamicDataSourceContextHolder;

/**
 * 多数据源处理
 * 
 * @author platform
 */
@Aspect
@Order(1)
@Component
public class DataSourceAspect
{
    @Pointcut("@annotation(com.platform.common.annotation.DataSource)"
            + "|| @within(com.platform.common.annotation.DataSource)"
            + "|| execution(* com.platform.system.service..*.*(..))")
    public void dsPointCut()
    {

    }

    @Around("dsPointCut()")
    public Object around(ProceedingJoinPoint point) throws Throwable
    {
        DataSource dataSource = getDataSource(point);
        String previous = DynamicDataSourceContextHolder.getDataSourceType();
        String current = previous == null ? DataSourceType.MASTER.name() : previous;
        String requested = dataSource == null ? DataSourceType.MASTER.name() : dataSource.value().name();
        if (TransactionSynchronizationManager.isActualTransactionActive() && !current.equals(requested))
        {
            throw new IllegalStateException("Cannot switch data source inside an active transaction");
        }
        DynamicDataSourceContextHolder.setDataSourceType(requested);
        try
        {
            return point.proceed();
        }
        finally
        {
            // 内层调用结束后恢复外层路由；最外层结束时释放线程变量。
            if (previous == null)
            {
                DynamicDataSourceContextHolder.clearDataSourceType();
            }
            else
            {
                DynamicDataSourceContextHolder.setDataSourceType(previous);
            }
        }
    }

    /**
     * 获取需要切换的数据源
     */
    public DataSource getDataSource(ProceedingJoinPoint point)
    {
        MethodSignature signature = (MethodSignature) point.getSignature();
        Class<?> targetClass = AopUtils.getTargetClass(point.getTarget());
        Method method = AopUtils.getMostSpecificMethod(signature.getMethod(), targetClass);
        DataSource dataSource = AnnotationUtils.findAnnotation(method, DataSource.class);
        if (dataSource == null)
        {
            dataSource = AnnotationUtils.findAnnotation(signature.getMethod(), DataSource.class);
        }
        if (dataSource != null)
        {
            return dataSource;
        }

        return AnnotationUtils.findAnnotation(targetClass, DataSource.class);
    }
}
