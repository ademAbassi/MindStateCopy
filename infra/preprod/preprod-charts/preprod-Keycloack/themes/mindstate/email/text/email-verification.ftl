${msg("emailVerificationSubject")! "Verify your MindState AI email"}

${msg("emailVerificationBodyText", user.firstName!'')!
"Please confirm your email to activate your account."}

${msg("emailVerificationLinkExpire", linkExpiration!)!}

${link}
