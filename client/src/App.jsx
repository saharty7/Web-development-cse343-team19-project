import { Link, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import AppLayout from "./components/AppLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import AccountEmailPage from "./pages/AccountEmailPage";
import { ResetPasswordPage, VerifyEmailPage } from "./pages/AccountLinkPages";
import ProfilePage from "./pages/ProfilePage";
import EditProfilePage from "./pages/EditProfilePage";
import CommunityPage from "./pages/CommunityPage";
import CreateCommunityPage from "./pages/CreateCommunityPage";
import ManageCommunitiesPage from "./pages/ManageCommunitiesPage";
import SearchPage from "./pages/SearchPage";
import CreatePostPage from "./pages/CreatePostPage";
import PostPage from "./pages/PostPage";
import FeedPage from "./pages/FeedPage";
import ChatPage from "./pages/ChatPage";

function NotFoundPage() {
  return (
    <section className="panel max-w-3xl p-6 sm:p-10">
      <h1 className="page-heading">Page not found</h1>
      <Link className="button-secondary mt-5" to="/">
        Go home
      </Link>
    </section>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<FeedPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<AccountEmailPage key="reset" />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />
          <Route path="resend-verification" element={<AccountEmailPage key="verification" verification />} />
          <Route path="user/:username" element={<ProfilePage />} />
          <Route path="communities" element={<ManageCommunitiesPage />} />
          <Route path="r/:name" element={<CommunityPage />} />
          <Route path="posts/:id" element={<PostPage />} />
          <Route path="r/:name/comments/:id" element={<PostPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="chat" element={<ChatPage />} />
            <Route path="settings/profile" element={<EditProfilePage />} />
            <Route path="communities/new" element={<CreateCommunityPage />} />
            <Route path="submit" element={<CreatePostPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
