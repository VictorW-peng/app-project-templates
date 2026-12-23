package com.platform.core.config;

import javax.sql.DataSource;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.scheduling.annotation.EnableScheduling;
import com.platform.core.cache.persistence.DatabaseCacheMapper;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
@ConditionalOnProperty(name = "platform.cache.type", havingValue = "database")
public class DatabaseCacheConfig
{
    @Bean
    public DatabaseCacheMapper databaseCacheMapper(@Qualifier("masterDataSource") DataSource master) throws Exception
    {
        // No routing datasource, PageHelper, shared SqlSessionFactory bean or automatic DDL.
        SqlSessionFactoryBean factory = new SqlSessionFactoryBean();
        factory.setDataSource(master);
        org.apache.ibatis.session.Configuration configuration = new org.apache.ibatis.session.Configuration();
        configuration.setDefaultStatementTimeout(10);
        configuration.setCacheEnabled(false);
        configuration.setLocalCacheScope(org.apache.ibatis.session.LocalCacheScope.STATEMENT);
        factory.setConfiguration(configuration);
        factory.setMapperLocations(new ClassPathResource("cache/DatabaseCacheMapper.xml"));
        return new SqlSessionTemplate(factory.getObject()).getMapper(DatabaseCacheMapper.class);
    }
}
