import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { ProtectedRoutes } from "./ProtectRoutes";

const Register = lazy(() =>
  import("../components/Register").then((m) => ({ default: m.Register })),
);

const LoginForm = lazy(() =>
  import("../components/LoginForm").then((m) => ({ default: m.LoginForm })),
);

const Welcome = lazy(() =>
  import("../components/Welcome").then((m) => ({ default: m.Welcome })),
);

const EmailVerification = lazy(() =>
  import("../components/EmailVerification").then((m) => ({
    default: m.EmailVerification,
  })),
);

const ResetPassword = lazy(() =>
  import("../components/ResetPassword").then((m) => ({
    default: m.ResetPassword,
  })),
);

const Layout = lazy(() =>
  import("../Dashboards/Layout/Layout").then((m) => ({ default: m.Layout })),
);

const AuthorDashboard = lazy(() => import("../Dashboards/AuthorDashboard"));
const ReaderDashboard = lazy(() => import("../Dashboards/ReaderDashboard"));

const PublishedBooks = lazy(() =>
  import("../Dashboards/Books/PublishedBooks").then((m) => ({
    default: m.PublishedBooks,
  })),
);

const BookDetail = lazy(() => import("../Dashboards/Books/BookDetail"));

const Cart = lazy(() =>
  import("../Dashboards/Orders/Cart").then((m) => ({ default: m.Cart })),
);

const CheckoutPage = lazy(() => import("../Dashboards/Orders/CheckoutPage"));

const ReaderLibrary = lazy(() =>
  import("../Dashboards/Books/ReaderLibrary").then((m) => ({
    default: m.ReaderLibrary,
  })),
);

const AuthorBooks = lazy(() =>
  import("../Dashboards/Books/AuthorBooks").then((m) => ({
    default: m.AuthorBooks,
  })),
);

const CreateBook = lazy(() => import("../Dashboards/Books/CreateBook"));
const ProfilePage = lazy(() => import("../Dashboards/ProfilePage"));
const ContentPage = lazy(() => import("../Dashboards/Books/ContentPage"));

function NavRoutes() {
  return (
    <Suspense>
      <Routes>
        <Route path={"/"} element={<Welcome />} />
        <Route path={"/register"} element={<Register />} />
        <Route path="/login" element={<LoginForm />} />

        {/* Reader dashboard paths */}
        <Route
          path="/dashboard/reader"
          element={
            <ProtectedRoutes requiredRole={"Reader"}>
              <Layout />
            </ProtectedRoutes>
          }
        >
          <Route index element={<ReaderDashboard />} />
          <Route
            path="/dashboard/reader/published-books"
            element={<PublishedBooks />}
          />
          <Route
            path="/dashboard/reader/published-books/:bookId"
            element={<BookDetail />}
          />
          <Route path="/dashboard/reader/cart" element={<Cart />} />
          <Route path="/dashboard/reader/order" element={<CheckoutPage />} />
          <Route path="/dashboard/reader/reading" element={<ReaderLibrary />} />
          <Route path=":bookId" element={<ContentPage />} />
        </Route>

        {/* Author dashboard paths */}
        <Route
          path="/dashboard/author"
          element={
            <ProtectedRoutes requiredRole={"Author"}>
              <Layout />
            </ProtectedRoutes>
          }
        >
          <Route index element={<AuthorDashboard />} />
          <Route path="/dashboard/author/my-books" element={<AuthorBooks />} />
          <Route
            path="/dashboard/author/published-books/:bookId"
            element={<BookDetail />}
          />
          <Route
            path="/dashboard/author/books/create"
            element={<CreateBook />}
          />

          <Route
            path="/dashboard/author/books/edit/:bookId"
            element={<CreateBook />}
          />
          {/* <Route path='/dashboard/author/print-orders' element={<AuthorPrintOrders />} />
                <Route path='/dashboard/author/earnings' element={<AuthorEarnings />} /> */}
        </Route>

        {/* Vendor dashboard paths */}
        <Route
          path="/dashboard/vendor"
          element={
            <ProtectedRoutes requiredRole={"Vendor"}>
              <div>Vendor Dashboard</div>
            </ProtectedRoutes>
          }
        />

        {/* Admin dashboard paths */}
        <Route
          path="/dashboard/admin"
          element={
            <ProtectedRoutes requiredRole={"Admin"}>
              <div>Admin Dashboard</div>
            </ProtectedRoutes>
          }
        />
        <Route
          path="/dashboard/profile"
          element={
            <ProtectedRoutes>
              <Layout />
            </ProtectedRoutes>
          }
        >
          <Route index element={<ProfilePage />} />
        </Route>
        <Route path="/auth/verify-email" element={<EmailVerification />} />
        <Route path="/forgot-password" element={<ResetPassword />} />
      </Routes>
    </Suspense>
  );
}

export { NavRoutes };
