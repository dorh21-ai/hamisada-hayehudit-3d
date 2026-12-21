# עבודה משותפת על המסעדה

דור עובד בענף [dor](https://github.com/dorh21-ai/hamisada-hayehudit-3d/tree/dor) ושפרה בענף [shifra](https://github.com/dorh21-ai/hamisada-hayehudit-3d/tree/shifra). הגרסה המיועדת לפרסום נמצאת בענף `main`.

## מתחילים שינוי

1. ב־GitHub Desktop פתחו את המאגר, עברו לענף האישי ובחרו **Fetch origin**. אם מופיע **Pull origin**, משכו את העדכונים.
2. שמרו שינויים מקומיים ועדכנו את הענף האישי בשינויים שכבר מוזגו ל־`main`. בקשו מ־Codex לשלב את `origin/main` בענף האישי אם אתם עובדים דרכו.
3. ערכו את קובצי המקור תחת `src/` ואת המודלים והתמונות תחת `dist/assets/`. אם שניכם עורכים אותו מודל, תיאמו מראש מי מעדכן אותו. אי אפשר למזג אוטומטית שתי גרסאות שונות של קובץ GLB.
4. לאחר התקנת התלויות עם `npm ci`, הריצו `npm run build` ואז `npm test`. הפעילו `npm start` ופתחו את [התצוגה המקומית](http://127.0.0.1:8000/).
5. בדקו את הקבצים ששונו, כולל תוצרי הבנייה. בחרו **Commit** ואז **Push origin**.

## מבקשים אישור

פתחו [בקשה מענף דור](https://github.com/dorh21-ai/hamisada-hayehudit-3d/compare/main...dor) או [בקשה מענף שפרה](https://github.com/dorh21-ai/hamisada-hayehudit-3d/compare/main...shifra). ודאו שהיעד הוא `main`. אם כבר פתחתם בקשה לאותו שינוי, העלאה נוספת לענף מעדכנת אותה.

כתבו מה השתנה ומה כדאי לבדוק במחשב ובטלפון. כש־Netlify מסיים את הבנייה, פתחו את הקישור לתצוגה המקדימה מתוך בקשת המיזוג. בדקו את התנועה, את החלפת המנות ואת התפריט בנייד.

רק החשבון `dorh21-ai` יכול למזג ל־`main`. דור בודק את הגרסה האחרונה ולוחץ **Merge pull request** ואז **Confirm merge** רק כשהיא מוכנה לפרסום. גם כשדור מחבר את הבקשה בעצמו, האישור שלו הוא פעולת המיזוג. השאירו את ענפי העבודה הקבועים זמינים למשימה הבאה.

## הדרכות וידאו

- [עבודה ב־GitHub בעברית עם אפק](https://www.youtube.com/watch?v=HVXcgYAMGbA)
- [הדגמה של GitHub Desktop באנגלית](https://www.youtube.com/watch?v=g2XjJhrGGg4&t=94s)
- [פתיחת בקשת מיזוג באנגלית](https://www.youtube.com/watch?v=g2XjJhrGGg4&t=270s)
