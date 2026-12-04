const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOtpEmailTemplate({ code, email = '', expiresMinutes = 5 }) {
  const safeCode = escapeHtml(String(code ?? '').trim());
  const safeEmail = escapeHtml(String(email ?? '').trim());
  const mins = Number(expiresMinutes) > 0 ? Number(expiresMinutes) : 5;

  // Hagzy Warm Human Consumer Design Tokens
  const bgPage = '#F7F5F0';
  const bgCard = '#FFFFFF';
  const bgCream = '#FAF8F4';
  const bgPill = '#F0ECE4';
  const ink = '#171614';
  const inkSecondary = '#4A453E';
  const inkMuted = '#6B655C';
  const inkSubtle = '#8C8479';
  const borderWarm = '#E5E0D7';
  const borderHairline = '#EFECE5';
  const vermilion = '#E8381C';

  const subject = `${safeCode} هو رمز التحقق الخاص بك · Hagzy`;
  const preheader = `رمز تسجيل الدخول الخاص بك هو ${safeCode} — صالح لمدة ${mins} دقائق. Your Hagzy sign-in code is valid for ${mins} minutes.`;

  const text = `حجزي · Hagzy

رمز التحقق الخاص بك:
${String(code ?? '').trim()}

هذا الرمز صالح لمدة ${mins} دقائق ويُستخدم لمرة واحدة فقط.
لن يطلب منك فريق حجزي مشاركة هذا الرمز أبداً. إذا لم تطلب تسجيل الدخول، يمكنك تجاهل هذه الرسالة بأمان.

---
Your Hagzy verification code: ${String(code ?? '').trim()}
Valid for ${mins} minutes. Never share this code with anyone.

Hagzy · حجوزاتك بسهولة
https://hagzy.shop`;

  const recipientRow = safeEmail
    ? `<p class="ink-subtle" style="margin: 0 0 10px 0; font-size: 12px; line-height: 1.5; color: ${inkSubtle};">
        أُرسلت إلى <span class="ink-muted" dir="ltr" style="color: ${inkMuted}; font-weight: 500;">${safeEmail}</span>
      </p>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${subject}</title>
  <!--[if !mso]><!-->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Readex+Pro:wght@400;500;600;700&display=swap" rel="stylesheet">
  <!--<![endif]-->
  <style>
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    body, table, td, p, a {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    img {
      border: 0;
      outline: none;
      text-decoration: none;
      -ms-interpolation-mode: bicubic;
    }
    .otp-code {
      user-select: all;
      -webkit-user-select: all;
    }
    @media only screen and (max-width: 520px) {
      .outer-wrap {
        padding: 20px 12px !important;
      }
      .card-pad {
        padding: 28px 22px 24px 22px !important;
      }
      .footer-pad {
        padding: 18px 22px 22px 22px !important;
      }
      .otp-code {
        font-size: 32px !important;
        letter-spacing: 8px !important;
        text-indent: 8px !important;
      }
    }
    @media (prefers-color-scheme: dark) {
      body, .email-bg {
        background-color: #121110 !important;
      }
      .card-surface {
        background-color: #1C1A18 !important;
        border-color: #35312C !important;
      }
      .accent-bar {
        background-color: #FF5C40 !important;
      }
      .brand-dot {
        background-color: #FF5C40 !important;
      }
      .status-pill {
        background-color: #262320 !important;
        color: #BEB7AD !important;
      }
      .otp-surface {
        background-color: #25221F !important;
        border-color: #35312C !important;
      }
      .otp-divider {
        border-top-color: #35312C !important;
      }
      .section-divider {
        border-top-color: #2E2A26 !important;
      }
      .footer-surface {
        background-color: #171513 !important;
        border-top-color: #2E2A26 !important;
      }
      .ink-primary {
        color: #F5F2EB !important;
      }
      .ink-secondary {
        color: #D2CBC1 !important;
      }
      .ink-muted {
        color: #A8A095 !important;
      }
      .ink-subtle {
        color: #857D73 !important;
      }
      .logo-frame {
        border-color: #35312C !important;
      }
    }
  </style>
</head>
<body class="email-bg" style="margin: 0; padding: 0; background-color: ${bgPage}; font-family: 'Readex Pro', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Tahoma, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: ${ink};">
  <!-- Hidden Preheader Text -->
  <div style="display: none; font-size: 1px; color: ${bgPage}; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden; mso-hide: all;">
    ${preheader}&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;
  </div>

  <table role="presentation" class="email-bg outer-wrap" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${bgPage}; padding: 40px 16px;">
    <tr>
      <td align="center">
        <!-- Main Card -->
        <table role="presentation" class="card-surface" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 480px; background-color: ${bgCard}; border: 1px solid ${borderWarm}; border-radius: 16px; overflow: hidden;">
          <!-- Vermilion Signature Accent Strip -->
          <tr>
            <td class="accent-bar" height="3" style="height: 3px; line-height: 3px; font-size: 0; background-color: ${vermilion};">&nbsp;</td>
          </tr>

          <!-- Card Body -->
          <tr>
            <td class="card-pad" style="padding: 32px 34px 28px 34px;">
              <!-- Brand Header -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 28px;">
                <tr>
                  <td align="right" style="vertical-align: middle;">
                    <table role="presentation" border="0" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align: middle; padding-left: 11px;">
                          <img class="logo-frame" src="https://hagzy.shop/icons/Icon-192.png" width="36" height="36" alt="Hagzy" style="width: 36px; height: 36px; border-radius: 9px; display: block; border: 1px solid ${borderWarm};" />
                        </td>
                        <td style="vertical-align: middle;">
                          <span class="ink-primary" style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 19px; font-weight: 800; color: ${ink}; letter-spacing: -0.4px; vertical-align: middle;">Hagzy</span>
                          <span class="brand-dot" style="display: inline-block; width: 5px; height: 5px; border-radius: 50%; background-color: ${vermilion}; vertical-align: middle; margin: 0 6px;"></span>
                          <span class="ink-muted" style="font-size: 15px; font-weight: 500; color: ${inkMuted}; vertical-align: middle;">حجزي</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="left" style="vertical-align: middle;">
                    <span class="status-pill" style="display: inline-block; background-color: ${bgPill}; color: ${inkMuted}; font-size: 11px; font-weight: 600; padding: 5px 11px; border-radius: 999px; letter-spacing: 0.1px;">
                      تحقق آمن
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Arabic Heading & Intro -->
              <h1 class="ink-primary" style="margin: 0 0 8px 0; font-size: 22px; font-weight: 700; color: ${ink}; line-height: 1.35; letter-spacing: -0.2px;">
                رمز التحقق الخاص بك
              </h1>
              <p class="ink-secondary" style="margin: 0 0 24px 0; font-size: 14.5px; line-height: 1.7; color: ${inkSecondary};">
                استخدم الرمز التالي لإتمام تسجيل الدخول إلى حسابك في حجزي.
              </p>

              <!-- Editorial OTP Pass Box -->
              <table role="presentation" class="otp-surface" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: ${bgCream}; border: 1px solid ${borderWarm}; border-radius: 12px; margin-bottom: 22px;">
                <tr>
                  <td align="center" style="padding: 20px 16px 18px 16px;">
                    <p class="ink-subtle" style="margin: 0 0 10px 0; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 11px; font-weight: 600; letter-spacing: 0.8px; text-transform: uppercase; color: ${inkSubtle};" dir="ltr">
                      ONE-TIME PASSCODE
                    </p>
                    <span class="otp-code ink-primary" style="font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace; font-size: 38px; font-weight: 800; letter-spacing: 10px; color: ${ink}; display: inline-block; line-height: 1.15; text-indent: 10px;" dir="ltr">${safeCode}</span>
                  </td>
                </tr>
                <tr>
                  <td class="otp-divider" align="center" style="border-top: 1px solid ${borderHairline}; padding: 11px 16px;">
                    <span class="brand-dot" style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background-color: ${vermilion}; vertical-align: middle; margin-left: 6px;"></span>
                    <span class="ink-muted" style="font-size: 12.5px; font-weight: 500; color: ${inkMuted}; vertical-align: middle;">
                      صالح لمدة ${mins} دقائق
                    </span>
                    <span class="ink-subtle" style="font-size: 12px; color: ${inkSubtle}; margin: 0 6px; vertical-align: middle;">·</span>
                    <span class="ink-subtle" style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 12px; font-weight: 500; color: ${inkSubtle}; vertical-align: middle;" dir="ltr">
                      Expires in ${mins} min
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Security Guidance (Arabic) -->
              <p class="ink-secondary" style="margin: 0 0 16px 0; font-size: 13px; line-height: 1.7; color: ${inkSecondary};">
                يُستخدم هذا الرمز لمرة واحدة فقط ولن يطلب منك فريق حجزي مشاركته أبداً. إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة بأمان.
              </p>

              <!-- English Companion Block -->
              <table role="presentation" class="section-divider" width="100%" border="0" cellspacing="0" cellpadding="0" style="border-top: 1px solid ${borderHairline};">
                <tr>
                  <td style="padding-top: 14px;" dir="ltr" align="left">
                    <p class="ink-subtle" style="margin: 0; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 12px; line-height: 1.6; color: ${inkSubtle};">
                      Enter this one-time code to sign in to your Hagzy account. Never share it with anyone. If you didn&rsquo;t request this code, you can safely ignore this email.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="footer-surface footer-pad" style="background-color: ${bgCream}; border-top: 1px solid ${borderHairline}; padding: 18px 34px 22px 34px; text-align: center;">
              ${recipientRow}
              <p class="ink-muted" style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: ${inkMuted};">
                <a class="ink-muted" href="https://hagzy.shop" style="color: ${inkMuted}; text-decoration: none; font-weight: 600;">hagzy.shop</a>
                <span class="ink-subtle" style="color: ${inkSubtle}; margin: 0 8px;">·</span>
                <a class="ink-muted" href="https://hagzy.shop/support.html" style="color: ${inkMuted}; text-decoration: none;">الدعم</a>
                <span class="ink-subtle" style="color: ${inkSubtle}; margin: 0 8px;">·</span>
                <a class="ink-muted" href="https://hagzy.shop/privacy.html" style="color: ${inkMuted}; text-decoration: none;">الخصوصية</a>
              </p>
              <p class="ink-subtle" style="margin: 0; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 11px; color: ${inkSubtle};" dir="ltr">
                &copy; 2026 Hagzy &middot; All rights reserved
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

module.exports = { getOtpEmailTemplate };

// Preview rendering (Light + Dark mode)
if (require.main === module) {
  const { html } = getOtpEmailTemplate({ code: '739482', email: 'user@example.com' });
  const previewPath = path.resolve(__dirname, 'preview_email.html');
  fs.writeFileSync(previewPath, html, 'utf8');
  console.log('Written email HTML to:', previewPath);

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  if (fs.existsSync(chromePath)) {
    const outLight = path.resolve(__dirname, 'preview_email.png');
    execSync(`"${chromePath}" --headless=new --screenshot="${outLight}" --window-size=560,720 "file://${previewPath.replace(/\\/g, '/')}"`);
    console.log('Rendered light preview:', outLight);
  }
}
