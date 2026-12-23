package com.platform.web.controller.system;

import java.util.List;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.platform.common.annotation.Log;
import com.platform.common.core.controller.BaseController;
import com.platform.common.core.domain.AjaxResult;
import com.platform.common.core.page.TableDataInfo;
import com.platform.common.enums.BusinessType;
import com.platform.common.error.CommonErrorCode;
import com.platform.common.exception.ServiceException;
import com.platform.common.utils.poi.ExcelUtil;
import com.platform.system.domain.SysConfig;
import com.platform.system.service.ISysConfigService;
import com.platform.web.assembler.ConfigApiAssembler;
import com.platform.web.domain.request.system.ConfigCreateRequest;
import com.platform.web.domain.request.system.ConfigQueryRequest;
import com.platform.web.domain.request.system.ConfigUpdateRequest;

/**
 * 参数配置 信息操作处理
 *
 * @author platform
 */
@RestController
@RequestMapping("/system/config")
public class SysConfigController extends BaseController
{
    private final ISysConfigService configService;

    public SysConfigController(ISysConfigService configService)
    {
        this.configService = configService;
    }

    /**
     * 获取参数配置列表
     */
    @PreAuthorize("@ss.hasPermi('system:config:list')")
    @GetMapping("/list")
    public TableDataInfo list(ConfigQueryRequest request)
    {
        startPage();
        List<SysConfig> list = configService.selectConfigList(ConfigApiAssembler.toDomain(request));
        TableDataInfo result = getDataTable(list);
        result.setRows(ConfigApiAssembler.toVos(list));
        return result;
    }

    @Log(title = "参数管理", businessType = BusinessType.EXPORT)
    @PreAuthorize("@ss.hasPermi('system:config:export')")
    @PostMapping("/export")
    public void export(HttpServletResponse response, ConfigQueryRequest request)
    {
        List<SysConfig> list = configService.selectConfigList(ConfigApiAssembler.toDomain(request));
        ExcelUtil<SysConfig> util = new ExcelUtil<SysConfig>(SysConfig.class);
        util.exportExcel(response, list, "参数数据");
    }

    /**
     * 根据参数编号获取详细信息
     */
    @PreAuthorize("@ss.hasPermi('system:config:query')")
    @GetMapping(value = "/{configId}")
    public AjaxResult getInfo(@PathVariable Long configId)
    {
        return success(ConfigApiAssembler.toVo(configService.selectConfigById(configId)));
    }

    /**
     * 根据参数键名查询参数值
     */
    @PreAuthorize("@ss.hasPermi('system:config:query')")
    @GetMapping(value = "/configKey/{configKey}")
    public AjaxResult getConfigKey(@PathVariable String configKey)
    {
        return success(configService.selectConfigByKey(configKey));
    }

    /**
     * 新增参数配置
     */
    @PreAuthorize("@ss.hasPermi('system:config:add')")
    @Log(title = "参数管理", businessType = BusinessType.INSERT)
    @PostMapping
    public AjaxResult add(@Validated @RequestBody ConfigCreateRequest request)
    {
        SysConfig config = ConfigApiAssembler.toDomain(request);
        if (!configService.checkConfigKeyUnique(config))
        {
            throw new ServiceException(CommonErrorCode.CONFLICT,
                    "新增参数'" + config.getConfigName() + "'失败，参数键名已存在");
        }
        config.setCreateBy(getUsername());
        return toAjax(configService.insertConfig(config));
    }

    /**
     * 修改参数配置
     */
    @PreAuthorize("@ss.hasPermi('system:config:edit')")
    @Log(title = "参数管理", businessType = BusinessType.UPDATE)
    @PutMapping
    public AjaxResult edit(@Validated @RequestBody ConfigUpdateRequest request)
    {
        SysConfig config = ConfigApiAssembler.toDomain(request);
        if (!configService.checkConfigKeyUnique(config))
        {
            throw new ServiceException(CommonErrorCode.CONFLICT,
                    "修改参数'" + config.getConfigName() + "'失败，参数键名已存在");
        }
        config.setUpdateBy(getUsername());
        return toAjax(configService.updateConfig(config));
    }

    /**
     * 删除参数配置
     */
    @PreAuthorize("@ss.hasPermi('system:config:remove')")
    @Log(title = "参数管理", businessType = BusinessType.DELETE)
    @DeleteMapping("/{configIds}")
    public AjaxResult remove(@PathVariable Long[] configIds)
    {
        configService.deleteConfigByIds(configIds);
        return success();
    }

    /**
     * 刷新参数缓存
     */
    @PreAuthorize("@ss.hasPermi('system:config:remove')")
    @Log(title = "参数管理", businessType = BusinessType.CLEAN)
    @DeleteMapping("/refreshCache")
    public AjaxResult refreshCache()
    {
        configService.resetConfigCache();
        return success();
    }
}
