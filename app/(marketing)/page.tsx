import { database } from "@/lib/rushdb";
import { Playground } from "./playground";
import styles from "./playground.module.css";

type ProductUpdate = {
  meta: string;
  date: string;
  title: string;
  copy: string;
};

async function getProductUpdates(): Promise<ProductUpdate[]> {
  try {
    const admin = database();
    const { data, error } = await admin
      .from("product_updates")
      .select("meta, title, copy, published_at")
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(6);

    if (error || !data?.length) {
      return [];
    }

    return data.map((update) => {
      const publishedDate = new Date(update.published_at as string);

      return {
        meta: update.meta,
        date: new Intl.DateTimeFormat("en-IN", {
          dateStyle: "medium",
        }).format(publishedDate),

        title: update.title,
        copy: update.copy,
      };
    });
  } catch {
    return [];
  }
}

export default async function LandingPage() {
  const updates = await getProductUpdates();
  return (
    <main id="top" tabIndex={-1} className={styles.page}>
      <Playground>
        {updates.length > 0 && (
          <details id="updates" tabIndex={-1} className={styles.resources}>
            <summary>What’s new</summary>
            {updates.map((update) => (
              <article key={update.title + update.date}>
                <time>{update.date}</time>
                <h3>{update.title}</h3>
                <p>{update.copy}</p>
              </article>
            ))}
          </details>
        )}
      </Playground>
    </main>
  );
}
