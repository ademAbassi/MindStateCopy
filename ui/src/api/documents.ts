import axios from "axios";


export async function uploadToMinio(clientId: string, file: File) {
  const formData = new FormData();
  formData.append("client_id", clientId);
  formData.append("file", file);

  const response = await fetch("http://localhost:8000/documents/upload", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Upload failed: ${response.statusText}`);
  }

  return await response.json();
}

