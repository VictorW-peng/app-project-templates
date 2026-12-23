/**
 * 自定义业务根包。真实功能在独立领域子包内实现，遵循本模块 README 与 AGENTS.md。
 * Controller、DTO/VO、Assembler、Service 和 Mapper 均位于本模块的领域子包内。
 * 由 platform-server 统一启动，复用平台认证、权限、审计和异常处理。
 */
package com.platform.business;
