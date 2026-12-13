import 'package:flutter/material.dart';

import '../theme.dart';

class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 42});

  final double size;

  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: size,
    child: CustomPaint(painter: _BrandMarkPainter()),
  );
}

class _BrandMarkPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.shortestSide / 100;
    canvas.save();
    canvas.scale(scale);

    final outline = Paint()
      ..color = AppColors.ink
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final softLine = Paint()
      ..color = AppColors.green
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final muzzle = Path()
      ..moveTo(20, 45)
      ..cubicTo(22, 35, 32, 29, 44, 30)
      ..cubicTo(47, 25, 53, 25, 56, 30)
      ..cubicTo(68, 29, 78, 35, 80, 45)
      ..lineTo(82, 65)
      ..cubicTo(83, 75, 73, 81, 61, 83)
      ..cubicTo(56, 84, 53, 87, 50, 89)
      ..cubicTo(47, 87, 44, 84, 39, 83)
      ..cubicTo(27, 81, 17, 75, 18, 65)
      ..close();
    canvas.drawPath(muzzle, outline);

    final bridge = Path()
      ..moveTo(35, 34)
      ..cubicTo(40, 30, 45, 28, 50, 28)
      ..cubicTo(55, 28, 60, 30, 65, 34);
    canvas.drawPath(bridge, softLine);

    final ridges = Path()
      ..moveTo(27, 65)
      ..cubicTo(33, 70, 41, 72, 50, 72)
      ..cubicTo(59, 72, 67, 70, 73, 65)
      ..moveTo(32, 73)
      ..cubicTo(37, 76, 43, 77, 50, 77)
      ..cubicTo(57, 77, 63, 76, 68, 73);
    canvas.drawPath(ridges, outline..strokeWidth = 3);

    final nostrilPaint = Paint()..color = AppColors.ink;
    final leftNostril = Path()
      ..moveTo(31, 49)
      ..cubicTo(34, 45, 39, 44, 42, 48)
      ..cubicTo(45, 52, 43, 58, 39, 61)
      ..cubicTo(35, 64, 30, 61, 29, 57)
      ..cubicTo(28, 54, 29, 51, 31, 49)
      ..close();
    final rightNostril = Path()
      ..moveTo(69, 49)
      ..cubicTo(66, 45, 61, 44, 58, 48)
      ..cubicTo(55, 52, 57, 58, 61, 61)
      ..cubicTo(65, 64, 70, 61, 71, 57)
      ..cubicTo(72, 54, 71, 51, 69, 49)
      ..close();
    canvas.drawPath(leftNostril, nostrilPaint);
    canvas.drawPath(rightNostril, nostrilPaint);

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
