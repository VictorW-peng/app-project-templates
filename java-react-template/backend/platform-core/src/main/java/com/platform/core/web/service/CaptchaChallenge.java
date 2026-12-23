package com.platform.core.web.service;

/** 单次登录验证码挑战；image 为 base64 图片，id 用于缓存校验。 */
public record CaptchaChallenge(String imageBase64, String captchaId)
{
}
