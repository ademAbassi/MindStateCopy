${msg("passwordResetSubject")! "Reset your MindState AI password"}

${msg("passwordResetBodyText", user.firstName!'')!
"We received a request to reset your password."}

${msg("passwordResetLinkExpire", linkExpiration!)!}

${link}
