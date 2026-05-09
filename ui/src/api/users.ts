import { apiClient } from "./client/apiClient";
import { User } from "../types";


/*
export async function createUser(user: User) {
    try {
        const response = await users.post("/", user);
        return response.data; // { message: "created", user_id: "..." }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to create user";
        throw new Error(message);
    }
}*/
// New payload type just for admin user creation
export interface AdminCreateUserPayload {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  password: string;
  role: string;
  client_id?: string;
}

export interface AdminUpdateUserPayload {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  job_title?: string;
  password?: string;
  role?: string;
  default_workspace_id?: string;
  costs_limit?: number;
}
// ===============================
// CREATE USER (ADMIN PROVISION)
// ===============================
export async function provisionUser(payload: AdminCreateUserPayload) {
  try {
    const response = await apiClient.post("/users/admin/provision", payload);
    return response.data;
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      "Failed to provision user";
    throw new Error(message);
  }
}

// ===============================
// LIST ALL USERS
// ===============================
export async function listUsers(clientId?: string) {
  try {
    console.log("🌐 Calling /users");
    const response = await apiClient.get("/users/admin/users", {
      params: clientId ? { client_id: clientId } : undefined,
    });
    return response.data.users as User[];
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      "Failed to fetch users";
    throw new Error(message);
  }
}

// ===============================
// GET A SINGLE USER
// ===============================
export async function getUser(userId: string | undefined) {
  try {
    console.log("🌐 Calling /users");
    const response = await apiClient.get(`/users/${userId}`);
    return response.data as User;
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      "Failed to fetch user";
    throw new Error(message);
  }
}



export async function updateUser(userId: string, payload: AdminUpdateUserPayload) {
  try {
    const response = await apiClient.put(`/users/${userId}`, payload);
    return response.data;
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      "Failed to update user";
    throw new Error(message);
  }
}

// ===============================
// UPDATE STATUS
// ===============================
export async function updateUserStatus(userId: string | undefined, status: string) {
  try {
    const response = await apiClient.put(`/users/${userId}/status`, null, {
      params: { status },
    });
    return response.data;
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      "Failed to update status";
    throw new Error(message);
  }
}

export async function deleteUser(userId: string | undefined) {
  try {
    console.log("🗑️ Calling DELETE /users/" + userId);

    const response = await apiClient.delete(`/users/${userId}`);
    return response.data;
  } catch (error: any) {
    const message =
      error.response?.data?.detail ||
      error.message ||
      "Failed to delete user";

    throw new Error(message);
  }
}


export async function updateOwnProfile(userId: string, payload: Omit<AdminUpdateUserPayload, "role">) {
  try {
    const res = await apiClient.put(`/users/${userId}/profile`, payload);
    return res.data;
  } catch (err: any) {
    const message = err.response?.data?.detail || err.message || "Failed to update user profile";
    throw new Error(message);
  }
}

export async function uploadUserImage(userId: string, file: File) {
  try {
    const form = new FormData();
    form.append("file", file);
    const res = await apiClient.put(`/users/${userId}/image`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data; // { profile_image, profile_image_url }
  } catch (err: any) {
    const message = err.response?.data?.detail || err.message || "Failed to upload image";
    throw new Error(message);
  }
}

export interface PlatformAccess {
  features: string[];
  catalogueAgentIds: string[];
  allowedModelIds?: string[];
  defaults?: string[];
}

export async function getMyPlatformAccess(): Promise<PlatformAccess> {
  const res = await apiClient.get("/users/me/platform-access");
  return res.data;
}

export async function getUserPlatformAccess(userId: string): Promise<PlatformAccess> {
  const res = await apiClient.get(`/users/${userId}/platform-access`);
  return res.data;
}

export async function updateUserPlatformAccess(userId: string, payload: PlatformAccess): Promise<PlatformAccess> {
  const res = await apiClient.put(`/users/${userId}/platform-access`, payload);
  return res.data;
}
