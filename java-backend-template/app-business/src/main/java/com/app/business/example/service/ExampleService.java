package com.app.business.example.service;

import java.util.List;
import org.springframework.stereotype.Service;
import com.app.business.example.domain.Tooling;

@Service
public class ExampleService
{
    public List<Tooling> list()
    {
        return List.of(new Tooling(1, "晶圆载具定位治具", "一号洁净间 A 区", "在用", "周琳"),
                new Tooling(2, "封装引线框架压块", "封装车间 B 区", "备用", "陈宇"),
                new Tooling(3, "测试插座校准治具", "测试中心 C 区", "校准中", "李珊"));
    }
}
