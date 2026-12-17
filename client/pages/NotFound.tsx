import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("Página não encontrada:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="text-center">
        <h1 className="font-display text-4xl">404</h1>
        <p className="mt-2 text-muted-foreground">Essa página não existe.</p>
        <Link to="/" className="mt-4 inline-block underline">
          Voltar ao início
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
