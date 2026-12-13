import 'package:cattleprint_mobile/theme.dart';
import 'package:cattleprint_mobile/widgets/brand_mark.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('brand mark paints on the paper surface', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildAppTheme(),
        home: const Scaffold(body: Center(child: BrandMark(size: 64))),
      ),
    );

    expect(find.byType(BrandMark), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(BrandMark),
        matching: find.byType(CustomPaint),
      ),
      findsOneWidget,
    );
  });
}
