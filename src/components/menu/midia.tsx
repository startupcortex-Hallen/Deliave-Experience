import { lazy, Suspense, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { FallbackProduto } from "./FallbackProduto";

const Representacao3D = lazy(() => import("./Representacao3D"));

export function ImagemProduto({
  url,
  nome,
  className,
  carregar = false,
  modelo3d,
}: {
  url: string | null | undefined;
  nome: string;
  className?: string;
  carregar?: boolean;
  modelo3d?: string | null;
}) {
  const [urlComErro, setUrlComErro] = useState<string | null>(null);

  useEffect(() => {
    setUrlComErro(null);
  }, [url]);

  if (url && urlComErro !== url) {
    return (
      <img
        src={url}
        alt={nome}
        loading={carregar ? "eager" : "lazy"}
        onError={() => setUrlComErro(url)}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  if (modelo3d) {
    return (
      <Suspense fallback={<FallbackProduto nome={nome} className={className} />}>
        <Representacao3D src={modelo3d} nome={nome} className={className} />
      </Suspense>
    );
  }

  return <FallbackProduto nome={nome} className={className} />;
}

export default ImagemProduto;
