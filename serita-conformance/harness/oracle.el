;;; oracle.el --- run one conformance case  -*- lexical-binding: t; -*-
;; Uses only documented interfaces. Reads the case file named by ORACLE_CASE
;; and prints one JSON object on standard output.
(require 'json)
(require 'org)

(defvar oracle--count 0)
(defvar oracle--words nil)
(defvar oracle--prompts nil)
(defvar oracle--texts nil)

(defun oracle--prompt (prompt &rest _)
  "Keep the prompt of a question that reads from the minibuffer."
  (push (if (stringp prompt) (substring-no-properties prompt) "") oracle--prompts))

(defun oracle--note (&rest args)
  "Count messages and keep all-caps words only."
  (let ((case-fold-search nil))
    (when (car args)
      (setq oracle--count (1+ oracle--count))
      (push (substring-no-properties (apply #'format-message args)) oracle--texts)
      (let ((text (apply #'format-message args)) (pos 0))
        (while (string-match "\\b[A-Z][A-Z]+\\b" text pos)
          (push (match-string 0 text) oracle--words)
          (setq pos (match-end 0)))))))

(defun oracle--lines ()
  "Per line: number, whether its start is visible, end-of-line invisibility."
  (save-excursion
    (goto-char (point-min))
    (let (rows (n 1))
      (while (not (eobp))
        (let* ((bol (line-beginning-position))
               (eol (line-end-position))
               (has-nl (< eol (point-max))))
          (push (list (cons 'n n)
                      (cons 'visible (if (invisible-p bol) :json-false t))
                      (cons 'eol (if has-nl (format "%S" (invisible-p eol)) :json-false)))
                rows))
        (setq n (1+ n))
        (forward-line 1))
      (vconcat (nreverse rows)))))

(let* ((case-file (getenv "ORACLE_CASE"))
       (c (with-temp-buffer
            (insert-file-contents case-file)
            (goto-char (point-min))
            (json-parse-string (buffer-string) :object-type 'alist)))
       (file (make-temp-file "oracle" nil ".org"))
       (err nil))
  (with-temp-file file (insert (alist-get 'input c)))
  (advice-add 'message :before #'oracle--note)
  (dolist (f '(read-from-minibuffer completing-read read-string read-char-exclusive read-char read-key read-number))
    (advice-add f :before #'oracle--prompt))
  (set-buffer (find-file-noselect file))
  (switch-to-buffer (current-buffer))
  (dolist (v (alist-get 'vars c))
    (set (make-local-variable (car v)) (cdr v)))
  (setq org-agenda-files (list file))
  (setq org-agenda-window-setup 'current-window)
  ;; Optional: a Lisp form for the case, run before the keys (agenda commands); `today' (YYYY-MM-DD) fixes the date Org takes as today.
  (let ((today (alist-get 'today c)) (form (alist-get 'eval c)))
    (when today
      (let ((abs (calendar-absolute-from-gregorian
                  (let ((p (split-string today "-"))) (list (string-to-number (nth 1 p)) (string-to-number (nth 2 p)) (string-to-number (nth 0 p)))))))
        (advice-add 'org-today :override (lambda () abs))))
    (when form
      (condition-case e (eval (car (read-from-string form)) t)
        (error (setq err (format "%S" e))))))
  (goto-char (if (alist-get 'eval c) (point) (point-min)))
  (unless (alist-get 'eval c) (forward-line (1- (alist-get 'line c))))
  (unless (alist-get 'eval c) (forward-char (alist-get 'col c)))
  (let ((keys (alist-get 'keys c)))
    (unless (string= keys "")
      (condition-case e
          (execute-kbd-macro (kbd keys))
        (error (setq err (symbol-name (car e))))
        (quit (setq err "quit")))))
  (princ
   (json-encode
    (list (cons 'id (alist-get 'id c))
          (cons 'meta (list (cons 'emacs emacs-version)
                            (cons 'org (org-version))))
          (cons 'text (buffer-substring-no-properties (point-min) (point-max)))
          (cons 'lines (oracle--lines))
          (cons 'point (list (cons 'line (line-number-at-pos))
                             (cons 'col (- (point) (line-beginning-position)))))
          (cons 'error (or err :json-false))
          (cons 'messages oracle--count)
          (cons 'words (vconcat (nreverse oracle--words)))
          (cons 'prompts (vconcat (nreverse oracle--prompts)))
          (cons 'texts (vconcat (nreverse oracle--texts))))))
  (terpri)
  (delete-file file)
  (kill-emacs 0))
