"""Nạp dữ liệu Iris mẫu khi chưa có dữ liệu."""
from sklearn.datasets import load_iris

from database import SessionLocal
from models import IrisData, IrisMau, IrisSpeciesChitiet, IrisSpeciesSoluoc, SampleFile

COLUMNS = ("Sepal_Length", "Sepal_Width", "Petal_Length", "Petal_Width")


def seed_demo():
    dataset = load_iris()
    with SessionLocal.begin() as db:
        if db.query(IrisData).first() is None:
            db.add_all([
                IrisData(Species_Name=str(dataset.target_names[label]),
                         **dict(zip(COLUMNS, map(float, sample))))
                for sample, label in zip(dataset.data, dataset.target)
            ])
        for label, name in enumerate(dataset.target_names):
            species = str(name)
            values = dataset.data[dataset.target == label]
            mean = [round(float(x), 2) for x in values.mean(axis=0)]
            if db.query(IrisMau).filter_by(Species_Name=species).first() is None:
                db.add(IrisMau(Species_Name=species, Sample_Count=len(values), **dict(zip(COLUMNS, mean))))
            petal = f"Cánh hoa trung bình dài {mean[2]:.2f} cm, rộng {mean[3]:.2f} cm."
            sepal = f"Đài hoa trung bình dài {mean[0]:.2f} cm, rộng {mean[1]:.2f} cm."
            note = f"Bộ Iris có {len(values)} mẫu {species.capitalize()}."
            if db.query(IrisSpeciesSoluoc).filter_by(Species_Name=species).first() is None:
                db.add(IrisSpeciesSoluoc(Species_Name=species, Petal_Feature=petal, Sepal_Feature=sepal,
                                        General_Feature=note, Habitat="Xem dữ liệu đo trong trang Phân tích."))
            if db.query(IrisSpeciesChitiet).filter_by(Species_Name=species).first() is None:
                db.add(IrisSpeciesChitiet(Species_Name=species, Petal_Detail=petal, Sepal_Detail=sepal,
                                          Data_Analysis=note))
        if db.query(SampleFile).filter_by(File_Name="iris-mau.csv").first() is None:
            db.add(SampleFile(File_Name="iris-mau.csv", File_Format="CSV",
                              Description="Tệp mẫu dự đoán hàng loạt", File_Path="/static/files/iris-mau.csv"))
