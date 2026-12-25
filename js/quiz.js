window.PM = window.PM || {};
  PM.Quiz = (function () {
    function shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = out[i]; out[i] = out[j]; out[j] = t;
      }
      return out;
    }

    function randomizeOptions(q) {
      const opts = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
      const validAns = (typeof q.answer === 'number' && q.answer >= 0 && q.answer < opts.length) ? q.answer : 0;
      const pairs = opts.map((text, idx) => ({ text, isCorrect: idx === validAns }));
      const mixed = shuffle(pairs);
      return {
        id: q.id,
        protocol: q.protocol,
        chapter: q.chapter,
        section: q.section,
        topic: q.topic || q.chapter,
        type: q.type || 'conceptual',
        tags: Array.isArray(q.tags) ? q.tags.slice() : ['RTL'],
        primaryTag: q.primaryTag || (Array.isArray(q.tags) && q.tags[0]) || 'RTL',
        specRef: q.specRef || '',
        difficulty: q.difficulty,
        difficultyLevel: q.difficultyLevel || 'INTERMEDIATE',
        question: q.question,
        options: mixed.map((p) => p.text),
        answer: Math.max(0, mixed.findIndex((p) => p.isCorrect)),
        explanation: q.explanation
      };
    }

    /**
     * Generates up to 10 unique MCQs strictly from sections the user actually viewed.
     * Supports 1+ hour sessions via 4-tier priority:
     *   1) Unseen viewed-section questions
     *   2) Previously missed (remediation) questions
     *   3) Retention expansion across other protocol sections ONLY when chapter is 100% read
     *   4) Oldest-seen recycled with freshly shuffled options
     */
    function generate({ protocol, chapterId, viewedSections, difficulty = 'all', recentIds = [], missedIds = [], allowRetentionExpand = false, maxCount = 10 }) {
      const rawEligible = PM.Questions.forViewedSections(protocol.name, chapterId, viewedSections, difficulty);
      const uniqueMap = new Map();
      rawEligible.forEach((q) => {
        if (q && q.id && !uniqueMap.has(q.id)) uniqueMap.set(q.id, q);
      });

      const recentSet = new Set(recentIds);
      const missedSet = new Set(missedIds);
      const primary = Array.from(uniqueMap.values());

      const tier1Unseen = shuffle(primary.filter((q) => !recentSet.has(q.id)));
      const tier2Missed = shuffle(primary.filter((q) => recentSet.has(q.id) && missedSet.has(q.id)));
      const tier4Recycled = primary
        .filter((q) => recentSet.has(q.id) && !missedSet.has(q.id))
        .sort((a, b) => recentIds.indexOf(b.id) - recentIds.indexOf(a.id)); // oldest first

      let combined = tier1Unseen.concat(tier2Missed, tier4Recycled);
      let retentionExpanded = false;

      if (combined.length < maxCount && allowRetentionExpand) {
        const usedIds = new Set(combined.map((q) => q.id));
        const protoPool = PM.Questions.forProtocol(protocol.name)
          .filter((q) => !usedIds.has(q.id) && PM.Questions.matchesDifficulty(q, difficulty));
        const extraMissed = shuffle(protoPool.filter((q) => missedSet.has(q.id)));
        const extraUnseen = shuffle(protoPool.filter((q) => !missedSet.has(q.id) && !recentSet.has(q.id)));
        const extraRest = shuffle(protoPool.filter((q) => !missedSet.has(q.id) && recentSet.has(q.id)));
        const extra = extraMissed.concat(extraUnseen, extraRest);
        if (extra.length > 0) {
          combined = combined.concat(extra);
          retentionExpanded = true;
        }
      }

      if (combined.length === 0) {
        return { questions: [], totalEligible: 0, limitedByFilter: difficulty !== 'all', retentionExpanded: false };
      }

      return {
        questions: combined.slice(0, maxCount).map(randomizeOptions),
        totalEligible: primary.length,
        limitedByFilter: false,
        retentionExpanded
      };
    }

    /**
     * Generates a randomized Final Exam strictly scoped to the given syllabus protocol names.
     * Never injects questions from outside the selected syllabus.
     */
    function generateFinalExam({ protocolNames, maxCount = 50 }) {
      const pool = PM.Questions.forProtocolList(protocolNames);
      const uniqueMap = new Map();
      pool.forEach((q) => {
        if (q && q.id && !uniqueMap.has(q.id)) uniqueMap.set(q.id, q);
      });
      const unique = shuffle(Array.from(uniqueMap.values()));
      return unique.slice(0, Math.min(maxCount, unique.length)).map(randomizeOptions);
    }

    function grade(questions, answersMap, passPct = 70) {
      let correct = 0;
      const details = questions.map((q, idx) => {
        const picked = typeof answersMap[idx] === 'number' ? answersMap[idx] : -1;
        const ok = picked === q.answer;
        if (ok) correct += 1;
        return {
          id: q.id,
          protocol: q.protocol,
          section: q.section,
          topic: q.topic || q.chapter,
          type: q.type || 'conceptual',
          tags: Array.isArray(q.tags) ? q.tags.slice() : ['RTL'],
          primaryTag: q.primaryTag || (Array.isArray(q.tags) && q.tags[0]) || 'RTL',
          specRef: q.specRef || '',
          difficulty: q.difficulty,
          difficultyLevel: q.difficultyLevel || 'INTERMEDIATE',
          question: q.question,
          options: q.options,
          correctIndex: q.answer,
          pickedIndex: picked,
          isCorrect: ok,
          explanation: q.explanation
        };
      });
      const total = questions.length;
      const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
      return { score: correct, total, incorrect: total - correct, pct, passed: pct >= passPct, passPct, details };
    }

    return { generate, generateFinalExam, grade, shuffle, randomizeOptions };
  })();

