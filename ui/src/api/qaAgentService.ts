// src/api/qaAgentService.ts
import { apiClient } from "./client/apiClient";

const API_BASE = "/qa";

export interface TestRun {
  id: string;
  test_case_id: string;
  status: string;
  last_run_at: string;
  notes: string;
}

export interface Bug {
  id: string;
  title: string;
  status: string;
  severity: string;
  description: string;
  linked_test_cases: string[];
}

export interface TestCase {
  id: string;
  title: string;
  steps: string[];
  expected: string;
  tags: string[];
}

export interface CodeGenResponse {
  code: string;
  framework?: string;
}

class QAAgentService {
  async chat(message: string): Promise<string> {
    const res = await apiClient.post(`${API_BASE}/chat`, { message });
    return res.data.reply;
  }

  async getFailedTests(): Promise<TestRun[]> {
    const res = await apiClient.get(`${API_BASE}/failed-tests`);
    return res.data;
  }

  async getBugs(): Promise<Bug[]> {
    const res = await apiClient.get(`${API_BASE}/bugs`);
    return res.data;
  }

  async getTestCases(): Promise<TestCase[]> {
    const res = await apiClient.get(`${API_BASE}/testcases`);
    return res.data;
  }

  async generateCode(payload: { natural_language?: string; test_case_id?: string }): Promise<CodeGenResponse> {
    const res = await apiClient.post(`${API_BASE}/generate-code`, payload);
    return res.data;
  }

  async health(): Promise<boolean> {
    try {
      await apiClient.get(`${API_BASE}/health`);
      return true;
    } catch {
      return false;
    }
  }
}

export const qaAgentService = new QAAgentService();