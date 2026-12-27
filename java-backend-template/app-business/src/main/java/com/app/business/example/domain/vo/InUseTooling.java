package com.app.business.example.domain.vo;

import java.util.List;

public record InUseTooling(List<Item> items)
{
    public record Item(long id, String name) {}
}
