<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
    <title>${msg("passwordResetSubject")! "Reset your MindState AI password"}</title>
</head>
<body style="margin:0;padding:0;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#0f0f1e;color:#111827;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0;">
    <tr>
        <td align="center">
            <table width="480" cellpadding="0" cellspacing="0"
                   style="background:#ffffff;border-radius:16px;overflow:hidden;">
                <tr>
                    <td style="height:4px;background:linear-gradient(135deg,#FF8B66,#FF6B9D,#C471ED,#A855F7);"></td>
                </tr>
                <tr>
                    <td style="padding:24px 28px;text-align:center;">
                        <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111827;">
                            MindState AI
                        </h1>
                        <p style="margin:0 0 24px;font-size:13px;letter-spacing:1px;color:#6b7280;text-transform:uppercase;">
                            Password reset
                        </p>
                        <p style="margin:0 0 16px;font-size:14px;color:#374151;line-height:1.5;">
                            ${msg("passwordResetBodyHtml", user.firstName!'')!
"We received a request to reset your password."}
                        </p>
                        <p style="margin:0 0 24px;font-size:13px;color:#6b7280;">
                            ${msg("passwordResetLinkExpire", linkExpiration!)!}
                        </p>
                        <a href="${link}"
                           style="display:inline-block;padding:12px 24px;border-radius:999px;
                                  background:linear-gradient(135deg,#FF8B66,#FF6B9D,#C471ED,#A855F7);
                                  color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
                            ${msg("passwordResetButton")! "Reset password"}
                        </a>
                        <p style="margin:24px 0 0;font-size:12px;color:#9ca3af;line-height:1.5;">
                            ${msg("passwordResetBodyFooterHtml", link)! "If the button doesn’t work, copy and paste the link into your browser:"}
                            <br/>
                            <span style="word-break:break-all;">${link}</span>
                        </p>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>
