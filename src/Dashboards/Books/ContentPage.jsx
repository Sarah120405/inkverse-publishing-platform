import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link, useOutletContext } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FaArrowLeft, FaBookOpen, FaUserEdit } from "react-icons/fa";
import api from "../../utils/api";
import { useAuth } from "../../context/AuthContext";
import {
  deleteSyncQueueItem,
  getPendingSyncQueue,
  getReadingProgress,
  queueReadingProgressSync,
  savedReadingProgress,
} from "../../utils/indexedDB";
import { registerBackgroundSync } from "../../utils/registerServiceWorker.js";

export default function ContentPage() {
  const { bookId } = useParams();
  // Step 3: tolerate a missing outlet context instead of crashing
  const { scrollRef } = useOutletContext() ?? {};
  const { authData } = useAuth();
  const userId = authData.user?.id;
  const [activeChapterId, setActiveChapterId] = useState(null);
  const hasRestoredProgress = useRef(false);
  const activeChapterIdRef = useRef(null);

  useEffect(() => {
    hasRestoredProgress.current = false;
  }, [bookId]);
  useEffect(() => {
    activeChapterIdRef.current = activeChapterId;
  }, [activeChapterId]);

  const {
    data: book,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["book-content", bookId],
    queryFn: async () => {
      const response = await api.get(`/book/my-library/${bookId}`);
      return response.data.data.data.book;
    },
    enabled: Boolean(bookId),
  });

  const { mutate: syncReadingProgress } = useMutation({
    mutationFn: async ({ bookId, ...progressData }) => {
      const res = await api.post(
        `/book/reading-progress/${bookId}`,
        progressData,
      );
      return res;
    },
    onSuccess: async (data, variable) => {
      try {
        console.log("SUCCESS: ", variable.bookId);

        await deleteSyncQueueItem(`${userId}:${variable.bookId}`);
      } catch (error) {
        console.error("Failed to clear sync queue:", error);
      }
    },
    onError: async (error, variables) => {
      const status = error.response?.status;

      const shouldQueue =
        !error.response || status >= 500 || status === 408 || status === 429;

      if (!shouldQueue) {
        console.error(
          "Reading progress sync failed:",
          error.response?.data || error.message,
        );
        return;
      }

      try {
        const { bookId: failedBookId, ...progressData } = variables;
        await queueReadingProgressSync(userId, failedBookId, progressData);
        await registerBackgroundSync();
      } catch (queueError) {
        console.error("Failed to queue reading progress:", queueError);
      }
      console.error(
        "Error syncing reading progress: ",
        error.response?.data || error.message,
      );
    },
  });

  const processPendingSyncQueue = useCallback(async () => {
    if (!userId || !navigator.onLine) return;

    try {
      const pendingItems = await getPendingSyncQueue();

      const userItems = pendingItems.filter(
        (item) => item.type === "READING_PROGRESS" && item.userId === userId,
      );

      for (const item of userItems) {
        try {
          await api.post(`/book/reading-progress/${item.bookId}`, item.data);

          await deleteSyncQueueItem(item.id);
        } catch (error) {
          const status = error.response?.status;

          console.error(
            `Failed to sync reading progress for book ${item.bookId}:`,
            error.response?.data || error.message,
          );

          // Stop processing if the failure is likely temporary.
          if (
            !error.response ||
            status >= 500 ||
            status === 408 ||
            status === 429
          ) {
            break;
          }
        }
      }
    } catch (error) {
      console.error("Failed to process reading progress queue:", error);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;

    if (navigator.onLine) {
      processPendingSyncQueue();
    }

    const handleOnline = () => {
      processPendingSyncQueue();
    };

    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [userId, processPendingSyncQueue]);

  const chapters = book?.content || [];

  // Restore the saved position, or record a first visit
  useEffect(() => {
    if (!book || chapters.length === 0 || !userId) return;
    if (hasRestoredProgress.current) return;

    const scroller = scrollRef?.current;
    if (!scroller) return;

    let cancelled = false;

    const restoreProgress = async () => {
      try {
        const savedProgress = await getReadingProgress(userId, bookId);
        // Web fonts change text height; restore only after they have loaded
        if (document.fonts?.ready) await document.fonts.ready;
        if (cancelled) return;

        // Step 2: chapter ids are always handled as strings
        const firstChapterId = String(chapters[0].id);

        if (!savedProgress) {
          setActiveChapterId(firstChapterId);
          await savedReadingProgress(userId, {
            bookId,
            currentChapterId: firstChapterId,
            scrollPosition: 0,
          });
          hasRestoredProgress.current = true;
          return;
        }

        const chapterToRestore = chapters.find(
          (chapter) =>
            String(chapter.id) === String(savedProgress.currentChapterId),
        );

        if (!chapterToRestore) {
          // The author removed or replaced this chapter: start from the top
          setActiveChapterId(firstChapterId);
          scroller.scrollTo({ top: 0, behavior: "instant" });
          hasRestoredProgress.current = true;
          return;
        }

        setActiveChapterId(String(chapterToRestore.id));

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (cancelled) return;

            const chapterElement = document.getElementById(
              `chapter-${chapterToRestore.id}`,
            );

            if (chapterElement) {
              if (savedProgress.scrollPosition != null) {
                scroller.scrollTo({
                  top: savedProgress.scrollPosition,
                  behavior: "instant",
                });
              } else {
                chapterElement.scrollIntoView({
                  behavior: "auto",
                  block: "start",
                });
              }
            }

            hasRestoredProgress.current = true;
          });
        });
      } catch (error) {
        console.error("Error restoring reading progress:", error);
        hasRestoredProgress.current = true;
      }
    };

    restoreProgress();

    return () => {
      cancelled = true;
    };
  }, [book, bookId, chapters, userId, scrollRef]);

  // Save the position while reading
  useEffect(() => {
    if (!book || chapters.length === 0 || !userId) return;
    const scroller = scrollRef?.current;
    if (!scroller) return;

    let timeoutId = null;
    let pending = null;

    const save = async () => {
      if (!pending || !hasRestoredProgress.current) return;
      const progressData = pending;
      pending = null;

      try {
        await savedReadingProgress(userId, {
          bookId,
          ...progressData,
        });

        if (!navigator.onLine) {
          await queueReadingProgressSync(userId, bookId, progressData);

          await registerBackgroundSync();
          return;
        }

        syncReadingProgress({
          bookId,
          ...progressData,
        });
      } catch (error) {
        console.error("Error saving reading progress:", error);
      }
    };

    const handleScroll = () => {
      if (!hasRestoredProgress.current) return;
      // While this page is being removed, the container shrinks and the browser
      // resets scrollTop to 0. That is not a reading position, so ignore it.
      if (!scroller.querySelector(".reader-chapter")) return;

      const isCompleted =
        scroller.scrollTop + scroller.clientHeight >=
        scroller.scrollHeight - 24;

      pending = {
        scrollPosition: scroller.scrollTop,
        currentChapterId: isCompleted
          ? String(chapters[chapters.length - 1].id)
          : activeChapterIdRef.current || String(chapters[0].id),
        isCompleted,
      };
      clearTimeout(timeoutId);
      timeoutId = setTimeout(save, 500);
    };

    const flush = () => {
      clearTimeout(timeoutId);
      save();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };

    scroller.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", flush);

    return () => {
      scroller.removeEventListener("scroll", handleScroll);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [book, bookId, chapters, userId, scrollRef, syncReadingProgress]);

  // Automatically select the first chapter when book data loads.
  useEffect(() => {
    if (chapters.length > 0 && !activeChapterId) {
      setActiveChapterId(String(chapters[0].id));
    }
  }, [chapters, activeChapterId]);

  // Track which chapter is currently visible.
  useEffect(() => {
    if (chapters.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleSections = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visibleSections.length > 0) {
          const chapterId = visibleSections[0].target.dataset.chapterId;

          setActiveChapterId(chapterId);
        }
      },
      {
        root: scrollRef?.current ?? null,
        rootMargin: "-10% 0px -65% 0px",
        threshold: [0, 0.25, 0.5, 0.75, 1],
      },
    );

    const sections = document.querySelectorAll(".reader-chapter");

    sections.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, [chapters, scrollRef]);

  const handleChapterNavigation = (chapterId) => {
    const chapterElement = document.getElementById(`chapter-${chapterId}`);

    if (chapterElement) {
      setActiveChapterId(String(chapterId));

      chapterElement.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-cream">
        <p className="text-lg">Loading your book...</p>
      </div>
    );
  }

  if (error) {
    const errorMessage =
      error.response?.data?.data?.message ||
      error.response?.data?.message ||
      "Unable to load this book. Please try again.";

    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        <p className="text-red-500 text-center">{errorMessage}</p>

        <Link
          to="/dashboard/reader/reading"
          className="text-gold hover:underline"
        >
          Back to Library
        </Link>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="p-6 text-center text-cream-dim">Book not found.</div>
    );
  }

  return (
    <div className="w-full min-h-screen text-cream">
      {/* Header */}
      <header className="mb-8">
        <Link
          to="/dashboard/reader/reading"
          className="inline-flex items-center gap-2 text-sm text-gold hover:text-gold/80 mb-6"
        >
          <FaArrowLeft />
          Back to Library
        </Link>

        <div className="flex flex-col sm:flex-row gap-6 items-start border border-border/40 rounded-lg p-5 bg-bg-secondary">
          {/* Book Cover */}
          <img
            src={book.coverImg || book.thumbnailImg}
            alt={book.title}
            className="w-32 h-44 object-cover rounded-md shadow-lg"
          />

          {/* Book Details */}
          <div className="flex-1">
            <h1 className="font-playfair text-3xl text-gold mb-3">
              {book.title}
            </h1>

            <p className="flex items-center gap-2 text-cream-dim mb-3">
              <FaUserEdit className="text-gold" />
              {book.author?.name || "Unknown Author"}
            </p>

            <div className="flex flex-wrap gap-5 text-sm text-cream-dim">
              {book.pages != null && (
                <span>
                  <strong className="text-cream">{book.pages}</strong> Pages
                </span>
              )}

              <span>
                <strong className="text-cream">{chapters.length}</strong>{" "}
                Chapters
              </span>

              <span className="flex items-center gap-2">
                <FaBookOpen className="text-gold" />
                Reading Mode
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Reader Layout */}
      <div className="grid grid-cols-12 gap-6 items-start">
        {/* Chapter Sidebar */}
        <aside className="col-span-12 lg:col-span-3 lg:sticky lg:top-6">
          <div className="border border-border/40 rounded-lg p-4 bg-bg-secondary">
            <h2 className="font-playfair text-xl text-gold mb-4">
              Table of Contents
            </h2>

            {chapters.length > 0 ? (
              <nav className="flex flex-col gap-2 max-h-[65vh] overflow-y-auto">
                {chapters.map((chapter, index) => (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => handleChapterNavigation(chapter.id)}
                    aria-current={
                      activeChapterId === String(chapter.id)
                        ? "location"
                        : undefined
                    }
                    className={`text-left px-3 py-3 rounded-md text-sm transition-colors ${
                      activeChapterId === String(chapter.id)
                        ? "bg-gold text-bg-primary font-semibold"
                        : "text-cream-dim hover:bg-bg-primary hover:text-gold"
                    }`}
                  >
                    <span className="block text-xs opacity-70 mb-1">
                      Chapter {index + 1}
                    </span>

                    <span>{chapter.title}</span>
                  </button>
                ))}
              </nav>
            ) : (
              <p className="text-sm text-cream-dim">No chapters available.</p>
            )}
          </div>
        </aside>

        {/* Continuous Reading Area */}
        <main className="col-span-12 lg:col-span-9">
          <article className="border border-border/40 rounded-lg bg-bg-secondary p-6 sm:p-10 lg:p-12">
            {chapters.length > 0 ? (
              <div className="max-w-3xl mx-auto">
                {chapters.map((chapter, index) => (
                  <section
                    key={chapter.id}
                    id={`chapter-${chapter.id}`}
                    data-chapter-id={chapter.id}
                    className="reader-chapter scroll-mt-8"
                  >
                    {/* Chapter Heading */}
                    <div className="text-center mb-8">
                      <p className="text-xs uppercase tracking-[0.2em] text-gold/70 mb-3">
                        Chapter {index + 1}
                      </p>

                      <h2 className="font-playfair text-2xl sm:text-3xl text-gold">
                        {chapter.title}
                      </h2>

                      <div className="w-16 h-px bg-gold/50 mx-auto mt-6" />
                    </div>

                    {/* Chapter Content */}
                    <div className="text-cream-dim text-base sm:text-lg leading-9 whitespace-pre-wrap break-words">
                      {chapter.content}
                    </div>

                    {/* Chapter Separator */}
                    {index !== chapters.length - 1 && (
                      <div className="flex items-center justify-center gap-3 my-16">
                        <div className="h-px w-12 bg-gold/30" />
                        <span className="text-gold text-sm">✦</span>
                        <div className="h-px w-12 bg-gold/30" />
                      </div>
                    )}
                  </section>
                ))}
              </div>
            ) : (
              <div className="text-center py-16">
                <FaBookOpen className="text-4xl text-gold mx-auto mb-4" />

                <h2 className="font-playfair text-xl text-cream mb-2">
                  No Chapters Available
                </h2>

                <p className="text-cream-dim">
                  The content for this book is not available yet.
                </p>
              </div>
            )}
          </article>

          {/* End of Book */}
          {chapters.length > 0 && (
            <div className="text-center py-12">
              <p className="font-playfair text-xl text-gold mb-2">The End</p>

              <p className="text-sm text-cream-dim mb-5">
                You have reached the end of this book.
              </p>

              <Link
                to="/dashboard/reader/reading"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-gold text-bg-primary font-semibold hover:bg-gold/90 transition-colors"
              >
                <FaArrowLeft />
                Back to My Library
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
