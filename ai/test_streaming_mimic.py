import requests
import sys

def test_streaming(message):
    url = "http://localhost:8000/ai/api/bank-agent/demo/mimic-stream"
    
    # We use stream=True in requests to handle the streaming response
    payload = {'message': message}
    
    print(f"Sending message: {message}")
    print("AI Response: ", end="", flush=True)
    
    try:
        # Note: We use data=payload for Form data in requests
        with requests.post(url, data=payload, stream=True) as response:
            if response.status_code != 200:
                print(f"\nError: {response.status_code}")
                print(response.text)
                return

            # Read chunks as they arrive
            for chunk in response.iter_content(chunk_size=None):
                if chunk:
                    # Print without newline to see the streaming effect
                    print(chunk.decode('utf-8'), end="", flush=True)
        print("\n\nStreaming complete.")
        
    except Exception as e:
        print(f"\nConnection error: {e}")
        print("Make sure the FastAPI server is running on http://localhost:8000")

if __name__ == "__main__":
    msg = "Explain how streaming works in a few sentences."
    if len(sys.argv) > 1:
        msg = " ".join(sys.argv[1:])
    test_streaming(msg)
