package com.app.business.example.domain.vo;

import java.util.List;

public record ExampleList(List<Item> items)
{
    public record Item(long id, String title, String description) {}
    /** Springdoc 的 AjaxResult 成功结构。 */
    public record ExampleResponse(int code, String msg, ExampleList data) {}
}
