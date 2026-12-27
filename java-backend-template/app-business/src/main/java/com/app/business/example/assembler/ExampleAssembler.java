package com.app.business.example.assembler;

import java.util.List;
import com.app.business.example.domain.Tooling;
import com.app.business.example.domain.vo.ExampleList;
import com.app.business.example.domain.vo.InUseTooling;

public final class ExampleAssembler
{
    private ExampleAssembler() {}

    public static InUseTooling inUse(List<Tooling> rows)
    {
        return new InUseTooling(rows.stream().filter(row -> "在用".equals(row.status()))
                .map(row -> new InUseTooling.Item(row.id(), row.name())).toList());
    }

    public static ExampleList toList(List<Tooling> rows)
    {
        return new ExampleList(rows.stream().map(row -> new ExampleList.Item(row.id(), row.name(),
                String.join(" · ", row.area(), row.status(), row.custodian()))).toList());
    }
}
