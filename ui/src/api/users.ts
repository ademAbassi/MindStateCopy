import axios from "axios";
import {User} from "../types";

const users = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/users`,
});


// ✅ Create a user
export async function createUser(user: User) {
    try {
        const response = await users.post("/", user);
        return response.data; // { message: "created", user_id: "..." }
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to create user";
        throw new Error(message);
    }
}

// ✅ Get a user
export async function getUser(userId: string) {
    try {
        const response = await users.get(`/${userId}`);
        return response.data as User;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to fetch user";
        throw new Error(message);
    }
}

// ✅ Get all users
export async function listUsers() {
    try {
        const response = await users.get("");
        return response.data.users as User[];
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Failed to fetch users";
        throw new Error(message);
    }
}

// ✅ Update status (and last_connection auto-updates on backend)
export async function updateUserStatus(userId: string, status: string) {
    const response = await users.put(`/${userId}/status`, null, {
        params: { status },
    });
    return response.data;
}