from .graph_mail import send_email_graph

def email_tool(to: str, subject: str, body: str):
    """
    Send a real email using Microsoft 365 via Microsoft Graph API.
    """
    print("\n📧 REAL EMAIL TOOL EXECUTION (Microsoft Graph)")
    print(f"Sending from configured SENDER_EMAIL to: {to}")
    return send_email_graph(to=to, subject=subject, body=body)
