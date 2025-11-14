def email_tool(to: str, subject: str, body: str):
    """
    Mock Email Tool: does NOT send real emails.
    Just simulates sending an email for testing.
    """
    print("\n📧 EMAIL TOOL INVOKED")
    print("To:", to)
    print("Subject:", subject)
    print("Body:\n", body)
    print("------------------------------------------------------")
    print("Email sent successfully (mock).")

    # Return data to the agent if we want round-trip
    return {
        "status": "success",
        "sent_to": to,
        "subject": subject
    }
