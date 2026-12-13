import 'package:flutter/material.dart';

class MuzzleReticlePainter extends CustomPainter {
  const MuzzleReticlePainter();

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = const Color(0xFFF5F3EA).withValues(alpha: 0.92)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final outer = RRect.fromRectAndRadius(
      Rect.fromLTWH(2, 2, size.width - 4, size.height - 4),
      const Radius.circular(28),
    );
    canvas.drawRRect(outer, line);

    final corner = Paint()
      ..color = const Color(0xFF9FB99A)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round;
    const length = 25.0;
    final w = size.width;
    final h = size.height;
    final corners = Path()
      ..moveTo(4, length)
      ..lineTo(4, 4 + 24)
      ..lineTo(length + 4, 4)
      ..moveTo(w - length - 4, 4)
      ..lineTo(w - 4, 4)
      ..lineTo(w - 4, length + 4)
      ..moveTo(4, h - length - 4)
      ..lineTo(4, h - 4)
      ..lineTo(length + 4, h - 4)
      ..moveTo(w - length - 4, h - 4)
      ..lineTo(w - 4, h - 4)
      ..lineTo(w - 4, h - length - 4);
    canvas.drawPath(corners, corner);

    final guide = Path()
      ..moveTo(size.width * 0.35, size.height * 0.82)
      ..cubicTo(
        size.width * 0.41,
        size.height * 0.87,
        size.width * 0.59,
        size.height * 0.87,
        size.width * 0.65,
        size.height * 0.82,
      );
    canvas.drawPath(guide, line..strokeWidth = 1.7);
    canvas.drawCircle(
      Offset(size.width / 2, size.height / 2),
      3,
      Paint()..color = const Color(0xFFF5F3EA),
    );
  }

  @override
  bool shouldRepaint(covariant MuzzleReticlePainter oldDelegate) => false;
}
