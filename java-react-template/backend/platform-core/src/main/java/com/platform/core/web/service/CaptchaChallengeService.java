package com.platform.core.web.service;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.Resource;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.util.FastByteArrayOutputStream;

import com.google.code.kaptcha.Producer;
import com.platform.common.config.PlatformProperties;
import com.platform.common.constant.CacheConstants;
import com.platform.common.constant.Constants;
import com.platform.common.core.cache.CacheService;
import com.platform.common.utils.sign.Base64;
import com.platform.common.utils.uuid.IdUtils;

import javax.imageio.ImageIO;

/**
 * 生成登录验证码；是否启用由 {@link UserDirectory#captchaEnabled()} 决定，本服务只负责生成与缓存。
 */
@Component
public class CaptchaChallengeService
{
    @Resource(name = "captchaProducer")
    private Producer captchaProducer;

    @Resource(name = "captchaProducerMath")
    private Producer captchaProducerMath;

    @Autowired
    private CacheService cacheService;

    public CaptchaChallenge create() throws IOException
    {
        String uuid = IdUtils.simpleUUID();
        String verifyKey = CacheConstants.CAPTCHA_CODE_KEY + uuid;

        String capStr;
        String code;
        BufferedImage image;
        String captchaType = PlatformProperties.getCaptchaType();
        if ("math".equals(captchaType))
        {
            String capText = captchaProducerMath.createText();
            capStr = capText.substring(0, capText.lastIndexOf("@"));
            code = capText.substring(capText.lastIndexOf("@") + 1);
            image = captchaProducerMath.createImage(capStr);
        }
        else
        {
            capStr = code = captchaProducer.createText();
            image = captchaProducer.createImage(capStr);
        }

        cacheService.setCacheObject(verifyKey, code, Constants.CAPTCHA_EXPIRATION, TimeUnit.MINUTES);
        FastByteArrayOutputStream os = new FastByteArrayOutputStream();
        ImageIO.write(image, "jpg", os);
        return new CaptchaChallenge(Base64.encode(os.toByteArray()), uuid);
    }
}
