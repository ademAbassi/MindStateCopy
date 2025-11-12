import WorkspacesInterface from "./components/Workspace/WorkspacesInterface";
import TranslatorInterface from "./components/Translate/TranslatorInterface";
import ConversationsInterface from "./components/Conversation/ConversationsInterface";
import AgentsList from "./components/Agent/AgentsList";
import AdminDashboard from "./components/Admin/AdminDashboard";
import ProfilePage from "./components/Profile/ProfilePage";



  <Route path="/workspaces" element={<WorkspacesInterface />} />
  <Route path="/translate" element={<TranslatorInterface />} />
  <Route path="/conversations" element={<ConversationsInterface />} />
  <Route path="/agents" element={<AgentsList />} />
  <Route path="/admin" element={<AdminDashboard />} />
  <Route path="/profile" element={<ProfilePage userId="" />} />

