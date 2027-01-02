import 'package:flutter/material.dart';

/// Shared presentation palette for the payroll administration workspace.
abstract final class SapphireAdmin {
  static const ink = Color(0xFF132D4A);
  static const primary = Color(0xFF173E67);
  static const navy = Color(0xFF0B1D35);
  static const gold = Color(0xFFC8A66A);
  static const canvas = Color(0xFFEEF2F7);
  static const line = Color(0xFFDCE5EE);
  static const muted = Color(0xFF62758B);

  static ThemeData theme(ThemeData base) => base.copyWith(
        colorScheme: const ColorScheme.light(
          primary: primary,
          onPrimary: Colors.white,
          secondary: gold,
          onSecondary: navy,
          surface: Colors.white,
          onSurface: ink,
          outline: line,
          surfaceContainerHighest: canvas,
        ),
        scaffoldBackgroundColor: canvas,
        canvasColor: Colors.white,
        dividerColor: line,
        textTheme: base.textTheme.apply(bodyColor: ink, displayColor: ink),
        cardTheme: const CardThemeData(
          color: Colors.white,
          surfaceTintColor: Colors.transparent,
          shadowColor: Color(0x16132D4A),
          elevation: 1,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(10)),
            side: BorderSide(color: line),
          ),
        ),
        dialogTheme: const DialogThemeData(
          backgroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(14)),
          ),
          titleTextStyle: TextStyle(
              color: ink, fontSize: 20, fontWeight: FontWeight.w700),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          labelStyle: const TextStyle(color: muted),
          hintStyle: const TextStyle(color: muted),
          contentPadding:
              const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(8),
            borderSide: const BorderSide(color: line),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(8),
            borderSide: const BorderSide(color: line),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(8),
            borderSide: const BorderSide(color: primary, width: 1.5),
          ),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            backgroundColor: primary,
            foregroundColor: Colors.white,
            minimumSize: const Size(0, 42),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            foregroundColor: primary,
            backgroundColor: Colors.white,
            side: const BorderSide(color: line),
            minimumSize: const Size(0, 42),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
            ),
          ),
        ),
        dataTableTheme: const DataTableThemeData(
          headingRowColor: WidgetStatePropertyAll(Color(0xFFE8EFF7)),
          headingTextStyle: TextStyle(
              color: ink, fontSize: 12, fontWeight: FontWeight.w700),
          dataTextStyle: TextStyle(color: ink, fontSize: 13),
          dividerThickness: .7,
          headingRowHeight: 44,
          dataRowMinHeight: 44,
        ),
        progressIndicatorTheme: const ProgressIndicatorThemeData(
          color: primary,
          linearTrackColor: canvas,
        ),
        checkboxTheme: CheckboxThemeData(
          fillColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.selected)
                ? primary
                : Colors.transparent,
          ),
          side: const BorderSide(color: muted),
        ),
      );
}

/// Describes the existing workflow; does not change publication or review state.
class SapphireWorkflowGuide extends StatelessWidget {
  const SapphireWorkflowGuide({super.key, required this.steps});

  final List<(IconData, String)> steps;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, constraints) {
          final columns = constraints.maxWidth >= 600 ? steps.length : 1;
          const gap = 8.0;
          final width = (constraints.maxWidth - (columns - 1) * gap) / columns;
          return Wrap(
            spacing: gap,
            runSpacing: gap,
            children: [
              for (final step in steps)
                SizedBox(
                  width: width,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: Colors.white,
                      border: Border.all(color: SapphireAdmin.line),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Row(
                        children: [
                          Icon(step.$1, size: 18, color: SapphireAdmin.primary),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              step.$2,
                              style: const TextStyle(
                                color: SapphireAdmin.ink,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      );
}
